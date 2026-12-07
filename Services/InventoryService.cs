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
        if (!_config.IsConfigured || _auth.CurrentSession is null) return [];
        var userId = _auth.CurrentSession.UserId;
        var url = $"{_config.Url}/rest/v1/kitchen_inventory?user_id=eq.{Uri.EscapeDataString(userId)}&order=category.asc,ingredient_name.asc";

        using var req = BuildRequest(HttpMethod.Get, url);
        var res = await _http.SendAsync(req);
        res.EnsureSuccessStatusCode();

        var json = await res.Content.ReadAsStringAsync();
        return ParseItems(json);
    }

    public async Task<KitchenInventoryItem> AddItemAsync(KitchenInventoryItem item)
    {
        if (_auth.CurrentSession is null) throw new InvalidOperationException("Not signed in.");
        var userId = _auth.CurrentSession.UserId;

        using var req = BuildRequest(HttpMethod.Post, $"{_config.Url}/rest/v1/kitchen_inventory");
        req.Headers.Add("Prefer", "return=representation");
        req.Content = JsonContent.Create(new
        {
            user_id = userId,
            ingredient_name = item.IngredientName.Trim(),
            quantity = item.Quantity,
            unit = item.Unit.Trim(),
            category = item.Category
        });

        var res = await _http.SendAsync(req);
        res.EnsureSuccessStatusCode();
        var json = await res.Content.ReadAsStringAsync();
        return ParseItems(json).First();
    }

    public async Task UpdateItemAsync(KitchenInventoryItem item)
    {
        if (_auth.CurrentSession is null) throw new InvalidOperationException("Not signed in.");
        var userId = _auth.CurrentSession.UserId;

        using var req = BuildRequest(
            HttpMethod.Patch,
            $"{_config.Url}/rest/v1/kitchen_inventory?id=eq.{Uri.EscapeDataString(item.Id)}&user_id=eq.{Uri.EscapeDataString(userId)}"
        );
        req.Content = JsonContent.Create(new
        {
            ingredient_name = item.IngredientName.Trim(),
            quantity = item.Quantity,
            unit = item.Unit.Trim(),
            category = item.Category,
            updated_at = DateTimeOffset.UtcNow
        });

        var res = await _http.SendAsync(req);
        res.EnsureSuccessStatusCode();
    }

    public async Task DeleteItemAsync(string id)
    {
        if (_auth.CurrentSession is null) throw new InvalidOperationException("Not signed in.");
        var userId = _auth.CurrentSession.UserId;

        using var req = BuildRequest(
            HttpMethod.Delete,
            $"{_config.Url}/rest/v1/kitchen_inventory?id=eq.{Uri.EscapeDataString(id)}&user_id=eq.{Uri.EscapeDataString(userId)}"
        );
        var res = await _http.SendAsync(req);
        res.EnsureSuccessStatusCode();
    }

    private HttpRequestMessage BuildRequest(HttpMethod method, string url)
    {
        var req = new HttpRequestMessage(method, url);
        req.Headers.Add("apikey", _config.AnonKey);
        req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _auth.CurrentSession!.AccessToken);
        return req;
    }

    private static List<KitchenInventoryItem> ParseItems(string json)
    {
        var list = new List<KitchenInventoryItem>();
        using var doc = JsonDocument.Parse(json);
        if (doc.RootElement.ValueKind != JsonValueKind.Array) return list;

        foreach (var el in doc.RootElement.EnumerateArray())
        {
            list.Add(new KitchenInventoryItem
            {
                Id = el.GetProperty("id").GetString() ?? string.Empty,
                UserId = el.GetProperty("user_id").GetString() ?? string.Empty,
                IngredientName = el.GetProperty("ingredient_name").GetString() ?? string.Empty,
                Quantity = el.GetProperty("quantity").GetDecimal(),
                Unit = el.GetProperty("unit").GetString() ?? string.Empty,
                Category = el.GetProperty("category").GetString() ?? "Other",
                CreatedAt = el.TryGetProperty("created_at", out var ca) ? ca.GetDateTimeOffset() : DateTimeOffset.UtcNow,
                UpdatedAt = el.TryGetProperty("updated_at", out var ua) ? ua.GetDateTimeOffset() : DateTimeOffset.UtcNow
            });
        }
        return list;
    }
}
