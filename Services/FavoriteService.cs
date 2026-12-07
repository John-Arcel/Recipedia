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

    public FavoriteService(HttpClient http, SupabaseConfig config, AuthService auth)
    {
        _http = http;
        _config = config;
        _auth = auth;
    }

    public async Task<HashSet<string>> GetFavoriteRecipeIdsAsync()
    {
        var ids = new HashSet<string>();
        if (!_config.IsConfigured) return ids;
        if (!await _auth.EnsureValidSessionAsync() || _auth.CurrentSession is null) return ids;

        try
        {
            var userId = _auth.CurrentSession.UserId;
            var url = $"{_config.Url}/rest/v1/favorite_recipes?user_id=eq.{Uri.EscapeDataString(userId)}&select=recipe_id";
            using var res = await SendWithAuthRetryAsync(() => BuildRequest(HttpMethod.Get, url));
            if (!res.IsSuccessStatusCode) return ids;

            var json = await res.Content.ReadAsStringAsync();
            if (string.IsNullOrWhiteSpace(json)) return ids;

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
        catch
        {
            // Return whatever was collected cleanly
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

        if (!res.IsSuccessStatusCode)
            throw new InvalidOperationException($"Unable to save favorite ({(int)res.StatusCode}).");
    }

    public async Task RemoveFavoriteAsync(string recipeId)
    {
        if (!_config.IsConfigured)
            throw new InvalidOperationException("Supabase is not configured.");
        if (!await _auth.EnsureValidSessionAsync() || _auth.CurrentSession is null)
            throw new InvalidOperationException("Your session has expired. Please sign in again.");

        var userId = _auth.CurrentSession.UserId;
        var url = $"{_config.Url}/rest/v1/favorite_recipes?user_id=eq.{Uri.EscapeDataString(userId)}&recipe_id=eq.{Uri.EscapeDataString(recipeId)}";
        using var res = await SendWithAuthRetryAsync(() => BuildRequest(HttpMethod.Delete, url));

        if (!res.IsSuccessStatusCode)
            throw new InvalidOperationException($"Unable to remove favorite ({(int)res.StatusCode}).");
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
}