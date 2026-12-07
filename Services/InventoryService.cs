using System.Globalization;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Recipedia.Models;

namespace Recipedia.Services;

public class InventoryService
{
    private readonly HttpClient _http;
    private readonly SupabaseConfig _config;
    private readonly AuthService _auth;

    public InventoryService(HttpClient http, SupabaseConfig config, AuthService auth)
    {
        _http = http;
        _config = config;
        _auth = auth;
    }

    public async Task<List<KitchenInventoryItem>> GetInventoryAsync()
    {
        if (!_config.IsConfigured) return [];
        if (!await _auth.EnsureValidSessionAsync() || _auth.CurrentSession is null) return [];

        var userId = _auth.CurrentSession.UserId;
        var url = $"{_config.Url}/rest/v1/kitchen_inventory?user_id=eq.{Uri.EscapeDataString(userId)}&order=category.asc,ingredient_name.asc";

        using var res = await SendWithAuthRetryAsync(() => BuildRequest(HttpMethod.Get, url));
        await EnsureSuccessAsync(res, "Unable to load kitchen inventory.");

        var json = await res.Content.ReadAsStringAsync();
        return ParseItems(json);
    }

    public async Task<KitchenInventoryItem> AddItemAsync(KitchenInventoryItem item)
    {
        if (!_config.IsConfigured)
            throw new InvalidOperationException("Supabase is not configured.");
        if (!await _auth.EnsureValidSessionAsync() || _auth.CurrentSession is null)
            throw new InvalidOperationException("Your session has expired. Please sign in again.");

        var userId = _auth.CurrentSession.UserId;

        using var res = await SendWithAuthRetryAsync(() =>
        {
            var req = BuildRequest(HttpMethod.Post, $"{_config.Url}/rest/v1/kitchen_inventory");
            req.Headers.Add("Prefer", "return=representation");
            req.Content = JsonContent.Create(new
            {
                user_id = userId,
                ingredient_name = item.IngredientName.Trim(),
                quantity = Math.Max(0.01m, item.Quantity),
                unit = (item.Unit ?? string.Empty).Trim(),
                category = item.Category
            });
            return req;
        });

        await EnsureSuccessAsync(res, "Unable to add ingredient.");
        var json = await res.Content.ReadAsStringAsync();
        return ParseItems(json).FirstOrDefault() ?? new KitchenInventoryItem
        {
            Id = Guid.NewGuid().ToString(),
            UserId = userId,
            IngredientName = item.IngredientName.Trim(),
            Quantity = item.Quantity,
            Unit = (item.Unit ?? string.Empty).Trim(),
            Category = item.Category,
            CreatedAt = DateTimeOffset.UtcNow,
            UpdatedAt = DateTimeOffset.UtcNow
        };
    }

    public async Task UpdateItemAsync(KitchenInventoryItem item)
    {
        if (!_config.IsConfigured)
            throw new InvalidOperationException("Supabase is not configured.");
        if (!await _auth.EnsureValidSessionAsync() || _auth.CurrentSession is null)
            throw new InvalidOperationException("Your session has expired. Please sign in again.");

        var userId = _auth.CurrentSession.UserId;

        using var res = await SendWithAuthRetryAsync(() =>
        {
            var req = BuildRequest(
                HttpMethod.Patch,
                $"{_config.Url}/rest/v1/kitchen_inventory?id=eq.{Uri.EscapeDataString(item.Id)}&user_id=eq.{Uri.EscapeDataString(userId)}"
            );
            req.Content = JsonContent.Create(new
            {
                ingredient_name = item.IngredientName.Trim(),
                quantity = Math.Max(0.01m, item.Quantity),
                unit = (item.Unit ?? string.Empty).Trim(),
                category = item.Category,
                updated_at = DateTimeOffset.UtcNow
            });
            return req;
        });

        await EnsureSuccessAsync(res, "Unable to update ingredient.");
    }

    public async Task DeleteItemAsync(string id)
    {
        if (!_config.IsConfigured)
            throw new InvalidOperationException("Supabase is not configured.");
        if (!await _auth.EnsureValidSessionAsync() || _auth.CurrentSession is null)
            throw new InvalidOperationException("Your session has expired. Please sign in again.");

        var userId = _auth.CurrentSession.UserId;

        using var res = await SendWithAuthRetryAsync(() => BuildRequest(
            HttpMethod.Delete,
            $"{_config.Url}/rest/v1/kitchen_inventory?id=eq.{Uri.EscapeDataString(id)}&user_id=eq.{Uri.EscapeDataString(userId)}"
        ));
        await EnsureSuccessAsync(res, "Unable to remove ingredient.");
    }

    private async Task<HttpResponseMessage> SendWithAuthRetryAsync(Func<HttpRequestMessage> buildRequest)
    {
        using var req = buildRequest();
        var res = await _http.SendAsync(req);
        if (res.StatusCode == HttpStatusCode.Unauthorized && await _auth.ForceRefreshSessionAsync())
        {
            res.Dispose();
            using var retryReq = buildRequest();
            return await _http.SendAsync(retryReq);
        }
        return res;
    }

    private HttpRequestMessage BuildRequest(HttpMethod method, string url)
    {
        var token = _auth.CurrentSession?.AccessToken ?? throw new InvalidOperationException("Not signed in.");
        var req = new HttpRequestMessage(method, url);
        req.Headers.Add("apikey", _config.AnonKey);
        req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return req;
    }

    private static async Task EnsureSuccessAsync(HttpResponseMessage res, string fallback)
    {
        if (res.IsSuccessStatusCode) return;
        var body = await res.Content.ReadAsStringAsync();
        string? detail = null;
        try
        {
            if (!string.IsNullOrWhiteSpace(body))
            {
                using var doc = JsonDocument.Parse(body);
                if (doc.RootElement.ValueKind == JsonValueKind.Object)
                {
                    if (doc.RootElement.TryGetProperty("message", out var msg) && msg.ValueKind == JsonValueKind.String)
                        detail = msg.GetString();
                    else if (doc.RootElement.TryGetProperty("error", out var err) && err.ValueKind == JsonValueKind.String)
                        detail = err.GetString();
                }
            }
        }
        catch { }

        throw new InvalidOperationException(detail ?? $"{fallback} ({(int)res.StatusCode})");
    }

    private static List<KitchenInventoryItem> ParseItems(string json)
    {
        var list = new List<KitchenInventoryItem>();
        if (string.IsNullOrWhiteSpace(json)) return list;

        using var doc = JsonDocument.Parse(json);
        if (doc.RootElement.ValueKind != JsonValueKind.Array) return list;

        foreach (var el in doc.RootElement.EnumerateArray())
        {
            if (el.ValueKind != JsonValueKind.Object) continue;

            var id = GetString(el, "id", string.Empty);
            if (string.IsNullOrWhiteSpace(id)) continue;

            list.Add(new KitchenInventoryItem
            {
                Id = id,
                UserId = GetString(el, "user_id", string.Empty),
                IngredientName = GetString(el, "ingredient_name", string.Empty),
                Quantity = GetDecimal(el, "quantity", 1m),
                Unit = GetString(el, "unit", string.Empty),
                Category = GetString(el, "category", "Other"),
                CreatedAt = GetDateTimeOffset(el, "created_at"),
                UpdatedAt = GetDateTimeOffset(el, "updated_at")
            });
        }
        return list;
    }

    private static string GetString(JsonElement el, string prop, string fallback)
    {
        if (!el.TryGetProperty(prop, out var val) || val.ValueKind is JsonValueKind.Null or JsonValueKind.Undefined)
            return fallback;
        return val.ValueKind == JsonValueKind.String ? (val.GetString() ?? fallback) : val.ToString();
    }

    private static decimal GetDecimal(JsonElement el, string prop, decimal fallback)
    {
        if (!el.TryGetProperty(prop, out var val)) return fallback;
        if (val.ValueKind == JsonValueKind.Number && val.TryGetDecimal(out var d)) return d;
        if (val.ValueKind == JsonValueKind.String && decimal.TryParse(val.GetString(), NumberStyles.Any, CultureInfo.InvariantCulture, out var parsed))
            return parsed;
        return fallback;
    }

    private static DateTimeOffset GetDateTimeOffset(JsonElement el, string prop)
    {
        if (el.TryGetProperty(prop, out var val) && val.ValueKind == JsonValueKind.String &&
            DateTimeOffset.TryParse(val.GetString(), CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out var dt))
        {
            return dt;
        }
        return DateTimeOffset.UtcNow;
    }
}