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
        if (!_config.IsConfigured || _auth.CurrentSession is null) return ids;

        var userId = _auth.CurrentSession.UserId;
        var url = $"{_config.Url}/rest/v1/favorite_recipes?user_id=eq.{Uri.EscapeDataString(userId)}&select=recipe_id";
        using var req = BuildRequest(HttpMethod.Get, url);
        var res = await _http.SendAsync(req);
        if (!res.IsSuccessStatusCode) return ids;

        var json = await res.Content.ReadAsStringAsync();
        using var doc = JsonDocument.Parse(json);
        if (doc.RootElement.ValueKind == JsonValueKind.Array)
        {
            foreach (var el in doc.RootElement.EnumerateArray())
            {
                var id = el.GetProperty("recipe_id").GetString();
                if (!string.IsNullOrEmpty(id)) ids.Add(id);
            }
        }
        return ids;
    }

    public async Task AddFavoriteAsync(string recipeId)
    {
        if (_auth.CurrentSession is null) return;
        using var req = BuildRequest(HttpMethod.Post, $"{_config.Url}/rest/v1/favorite_recipes");
        req.Headers.Add("Prefer", "resolution=ignore-duplicates");
        req.Content = JsonContent.Create(new
        {
            user_id = _auth.CurrentSession.UserId,
            recipe_id = recipeId
        });
        var res = await _http.SendAsync(req);
        res.EnsureSuccessStatusCode();
    }

    public async Task RemoveFavoriteAsync(string recipeId)
    {
        if (_auth.CurrentSession is null) return;
        var url = $"{_config.Url}/rest/v1/favorite_recipes?user_id=eq.{Uri.EscapeDataString(_auth.CurrentSession.UserId)}&recipe_id=eq.{Uri.EscapeDataString(recipeId)}";
        using var req = BuildRequest(HttpMethod.Delete, url);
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
}
