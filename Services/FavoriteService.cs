using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;

namespace Recipedia.Services;

public class FavoriteService
{
    private readonly HttpClient _http;
    private readonly SupabaseConfig _config;
    private readonly AuthService _auth;
    private readonly LocalStorageService _storage;

    public FavoriteService(HttpClient http, SupabaseConfig config, AuthService auth, LocalStorageService storage)
    {
        _http = http;
        _config = config;
        _auth = auth;
        _storage = storage;
    }

    public async Task<HashSet<string>> GetFavoriteRecipeIdsAsync()
    {
        var ids = new HashSet<string>();
        if (!_config.IsConfigured) return ids;
        if (!await _auth.EnsureValidSessionAsync() || _auth.CurrentSession is null) return ids;

        var userId = _auth.CurrentSession.UserId;

        try
        {
            var url = $"{_config.Url}/rest/v1/favorite_recipes?user_id=eq.{Uri.EscapeDataString(userId)}&select=recipe_id";
            using var res = await SendWithAuthRetryAsync(() => BuildRequest(HttpMethod.Get, url));
            if (res.IsSuccessStatusCode)
            {
                var json = await res.Content.ReadAsStringAsync();
                if (!string.IsNullOrWhiteSpace(json))
                {
                    using var doc = JsonDocument.Parse(json);
                    if (doc.RootElement.ValueKind == JsonValueKind.Array)
                    {
                        foreach (var el in doc.RootElement.EnumerateArray())
                        {
                            if (el.ValueKind == JsonValueKind.Object &&
                                el.TryGetProperty("recipe_id", out var prop) &&
                                prop.ValueKind == JsonValueKind.String)
                            {
                                var id = prop.GetString();
                                if (!string.IsNullOrEmpty(id)) ids.Add(id);
                            }
                        }
                    }
                }
            }
        }
        catch
        {
            // Keep local starter favorites even if remote query fails
        }

        var localIds = await GetLocalStarterFavoritesAsync(userId);
        foreach (var id in localIds)
        {
            ids.Add(id);
        }

        return ids;
    }

    public async Task AddFavoriteAsync(string recipeId)
    {
        if (!_config.IsConfigured)
            throw new InvalidOperationException("Supabase is not configured.");
        if (!await _auth.EnsureValidSessionAsync() || _auth.CurrentSession is null)
            throw new InvalidOperationException("Your session has expired. Please sign in again.");

        var userId = _auth.CurrentSession.UserId;

        if (!Guid.TryParse(recipeId, out _))
        {
            await SaveLocalStarterFavoriteAsync(userId, recipeId);
            return;
        }

        using var res = await SendWithAuthRetryAsync(() =>
        {
            var req = BuildRequest(HttpMethod.Post, $"{_config.Url}/rest/v1/favorite_recipes");
            req.Headers.Add("Prefer", "resolution=ignore-duplicates");
            req.Content = JsonContent.Create(new
            {
                user_id = userId,
                recipe_id = recipeId
            });
            return req;
        });

        if (res.IsSuccessStatusCode)
        {
            await RemoveLocalStarterFavoriteAsync(userId, recipeId);
            return;
        }

        var body = await res.Content.ReadAsStringAsync();
        var detail = ExtractApiError(body);

        // If starter Discover recipes are not yet seeded in public.recipes, persist locally per user
        if (IsStarterRecipeId(recipeId) &&
            (res.StatusCode == HttpStatusCode.Conflict ||
             res.StatusCode == HttpStatusCode.BadRequest ||
             (detail?.Contains("favorite_recipes_recipe_id_fkey", StringComparison.OrdinalIgnoreCase) ?? false) ||
             (detail?.Contains("foreign key", StringComparison.OrdinalIgnoreCase) ?? false)))
        {
            await SaveLocalStarterFavoriteAsync(userId, recipeId);
            return;
        }

        throw new InvalidOperationException(detail ?? $"Unable to save favorite ({(int)res.StatusCode}).");
    }

    public async Task RemoveFavoriteAsync(string recipeId)
    {
        if (!_config.IsConfigured)
            throw new InvalidOperationException("Supabase is not configured.");
        if (!await _auth.EnsureValidSessionAsync() || _auth.CurrentSession is null)
            throw new InvalidOperationException("Your session has expired. Please sign in again.");

        var userId = _auth.CurrentSession.UserId;
        await RemoveLocalStarterFavoriteAsync(userId, recipeId);

        if (!Guid.TryParse(recipeId, out _)) return;

        var url = $"{_config.Url}/rest/v1/favorite_recipes?user_id=eq.{Uri.EscapeDataString(userId)}&recipe_id=eq.{Uri.EscapeDataString(recipeId)}";
        using var res = await SendWithAuthRetryAsync(() => BuildRequest(HttpMethod.Delete, url));

        if (!res.IsSuccessStatusCode && !IsStarterRecipeId(recipeId))
        {
            var body = await res.Content.ReadAsStringAsync();
            var detail = ExtractApiError(body);
            throw new InvalidOperationException(detail ?? $"Unable to remove favorite ({(int)res.StatusCode}).");
        }
    }

    private static bool IsStarterRecipeId(string recipeId) =>
        recipeId.StartsWith("00000000-0000-4000-8000-00000000010", StringComparison.OrdinalIgnoreCase) ||
        recipeId.StartsWith("pub-", StringComparison.OrdinalIgnoreCase);

    private static string LocalFavoritesKey(string userId) => $"recipedia_starter_favorites_{userId}";

    private async Task<HashSet<string>> GetLocalStarterFavoritesAsync(string userId)
    {
        try
        {
            var list = await _storage.GetItemAsync<List<string>>(LocalFavoritesKey(userId));
            return list is null ? [] : new HashSet<string>(list, StringComparer.OrdinalIgnoreCase);
        }
        catch
        {
            return [];
        }
    }

    private async Task SaveLocalStarterFavoriteAsync(string userId, string recipeId)
    {
        var set = await GetLocalStarterFavoritesAsync(userId);
        if (set.Add(recipeId))
        {
            await _storage.SetItemAsync(LocalFavoritesKey(userId), set.ToList());
        }
    }

    private async Task RemoveLocalStarterFavoriteAsync(string userId, string recipeId)
    {
        var set = await GetLocalStarterFavoritesAsync(userId);
        if (set.Remove(recipeId))
        {
            await _storage.SetItemAsync(LocalFavoritesKey(userId), set.ToList());
        }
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

    private static string? ExtractApiError(string body)
    {
        if (string.IsNullOrWhiteSpace(body)) return null;
        try
        {
            using var doc = JsonDocument.Parse(body);
            if (doc.RootElement.ValueKind == JsonValueKind.Object)
            {
                if (doc.RootElement.TryGetProperty("message", out var msg) && msg.ValueKind == JsonValueKind.String)
                    return msg.GetString();
                if (doc.RootElement.TryGetProperty("error", out var err) && err.ValueKind == JsonValueKind.String)
                    return err.GetString();
            }
        }
        catch { }
        return null;
    }
}
