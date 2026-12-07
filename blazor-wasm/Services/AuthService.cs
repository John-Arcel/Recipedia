using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Recipedia.Models;

namespace Recipedia.Services;

public class AuthService
{
    private const string SessionStorageKey = "recipedia_supabase_session";
    private readonly HttpClient _http;
    private readonly SupabaseConfig _config;
    private readonly LocalStorageService _storage;

    public UserSession? CurrentSession { get; private set; }
    public bool IsInitialized { get; private set; }
    public bool IsAuthenticated => CurrentSession is not null && !string.IsNullOrWhiteSpace(CurrentSession.AccessToken);

    public event Action? OnAuthStateChanged;

    public AuthService(HttpClient http, SupabaseConfig config, LocalStorageService storage)
    {
        _http = http;
        _config = config;
        _storage = storage;
    }

    public async Task InitializeAsync()
    {
        if (IsInitialized) return;
        try
        {
            var saved = await _storage.GetItemAsync<UserSession>(SessionStorageKey);
            if (saved is not null && !string.IsNullOrWhiteSpace(saved.AccessToken))
            {
                if (saved.ExpiresAt > DateTimeOffset.UtcNow.AddMinutes(2))
                {
                    CurrentSession = saved;
                }
                else if (!string.IsNullOrWhiteSpace(saved.RefreshToken))
                {
                    await RefreshSessionAsync(saved.RefreshToken);
                }
                else
                {
                    await _storage.RemoveItemAsync(SessionStorageKey);
                }
            }
        }
        catch
        {
            CurrentSession = null;
        }
        finally
        {
            IsInitialized = true;
            OnAuthStateChanged?.Invoke();
        }
    }

    public async Task<(bool Success, string? Error)> RegisterAsync(string name, string email, string password)
    {
        if (!_config.IsConfigured)
            return (false, "Supabase URL and AnonKey must be configured in wwwroot/appsettings.json.");

        try
        {
            using var req = new HttpRequestMessage(HttpMethod.Post, $"{_config.Url}/auth/v1/signup");
            req.Headers.Add("apikey", _config.AnonKey);
            req.Content = JsonContent.Create(new
            {
                email = email.Trim().ToLowerInvariant(),
                password,
                data = new { name = name.Trim() }
            });

            var res = await _http.SendAsync(req);
            var body = await res.Content.ReadAsStringAsync();

            if (!res.okStatusCode())
            {
                return (false, ExtractSupabaseError(body) ?? "Unable to register account.");
            }

            using var doc = JsonDocument.Parse(body);
            var root = doc.RootElement;

            if (!root.TryGetProperty("access_token", out var tokenProp) || string.IsNullOrWhiteSpace(tokenProp.GetString()))
            {
                return (false, "Email confirmation appears enabled in Supabase Auth. Please disable 'Confirm email' in your Supabase Authentication settings.");
            }

            var session = ParseSessionFromAuthResponse(root, name.Trim());
            await SetSessionAsync(session);
            await EnsureProfileAsync(session);
            return (true, null);
        }
        catch (Exception ex)
        {
            return (false, $"Registration failed: {ex.Message}");
        }
    }

    public async Task<(bool Success, string? Error)> LoginAsync(string email, string password)
    {
        if (!_config.IsConfigured)
            return (false, "Supabase URL and AnonKey must be configured in wwwroot/appsettings.json.");

        try
        {
            using var req = new HttpRequestMessage(HttpMethod.Post, $"{_config.Url}/auth/v1/token?grant_type=password");
            req.Headers.Add("apikey", _config.AnonKey);
            req.Content = JsonContent.Create(new
            {
                email = email.Trim().ToLowerInvariant(),
                password
            });

            var res = await _http.SendAsync(req);
            var body = await res.Content.ReadAsStringAsync();

            if (!res.okStatusCode())
            {
                return (false, ExtractSupabaseError(body) ?? "Invalid email address or password.");
            }

            using var doc = JsonDocument.Parse(body);
            var session = ParseSessionFromAuthResponse(doc.RootElement, null);
            var profile = await FetchProfileAsync(session);
            if (profile is not null && !string.IsNullOrWhiteSpace(profile.Name))
            {
                session.Name = profile.Name;
            }
            await SetSessionAsync(session);
            return (true, null);
        }
        catch (Exception ex)
        {
            return (false, $"Sign in failed: {ex.Message}");
        }
    }

    public async Task LogoutAsync()
    {
        if (CurrentSession is not null && _config.IsConfigured)
        {
            try
            {
                using var req = new HttpRequestMessage(HttpMethod.Post, $"{_config.Url}/auth/v1/logout");
                req.Headers.Add("apikey", _config.AnonKey);
                req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", CurrentSession.AccessToken);
                await _http.SendAsync(req);
            }
            catch
            {
                // Always clear local session even if network fails
            }
        }

        CurrentSession = null;
        await _storage.RemoveItemAsync(SessionStorageKey);
        OnAuthStateChanged?.Invoke();
    }

    public async Task<(bool Success, string? Error)> UpdateProfileNameAsync(string newName)
    {
        if (CurrentSession is null) return (false, "Not signed in.");
        try
        {
            using var req = new HttpRequestMessage(
                HttpMethod.Patch,
                $"{_config.Url}/rest/v1/profiles?id=eq.{Uri.EscapeDataString(CurrentSession.UserId)}"
            );
            req.Headers.Add("apikey", _config.AnonKey);
            req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", CurrentSession.AccessToken);
            req.Headers.Add("Prefer", "return=representation");
            req.Content = JsonContent.Create(new
            {
                name = newName.Trim(),
                updated_at = DateTimeOffset.UtcNow
            });

            var res = await _http.SendAsync(req);
            if (!res.IsSuccessStatusCode)
            {
                var errBody = await res.Content.ReadAsStringAsync();
                return (false, ExtractSupabaseError(errBody) ?? "Unable to update profile.");
            }

            CurrentSession.Name = newName.Trim();
            await _storage.SetItemAsync(SessionStorageKey, CurrentSession);
            OnAuthStateChanged?.Invoke();
            return (true, null);
        }
        catch (Exception ex)
        {
            return (false, ex.Message);
        }
    }

    private async Task RefreshSessionAsync(string refreshToken)
    {
        try
        {
            using var req = new HttpRequestMessage(HttpMethod.Post, $"{_config.Url}/auth/v1/token?grant_type=refresh_token");
            req.Headers.Add("apikey", _config.AnonKey);
            req.Content = JsonContent.Create(new { refresh_token = refreshToken });
            var res = await _http.SendAsync(req);
            if (!res.IsSuccessStatusCode)
            {
                await _storage.RemoveItemAsync(SessionStorageKey);
                return;
            }
            var body = await res.Content.ReadAsStringAsync();
            using var doc = JsonDocument.Parse(body);
            var session = ParseSessionFromAuthResponse(doc.RootElement, null);
            await SetSessionAsync(session);
        }
        catch
        {
            CurrentSession = null;
            await _storage.RemoveItemAsync(SessionStorageKey);
        }
    }

    private async Task EnsureProfileAsync(UserSession session)
    {
        using var req = new HttpRequestMessage(HttpMethod.Post, $"{_config.Url}/rest/v1/profiles");
        req.Headers.Add("apikey", _config.AnonKey);
        req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", session.AccessToken);
        req.Headers.Add("Prefer", "resolution=merge-duplicates");
        req.Content = JsonContent.Create(new
        {
            id = session.UserId,
            name = session.Name
        });
        await _http.SendAsync(req);
    }

    private async Task<UserProfile?> FetchProfileAsync(UserSession session)
    {
        try
        {
            using var req = new HttpRequestMessage(
                HttpMethod.Get,
                $"{_config.Url}/rest/v1/profiles?id=eq.{Uri.EscapeDataString(session.UserId)}&select=id,name,created_at,updated_at"
            );
            req.Headers.Add("apikey", _config.AnonKey);
            req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", session.AccessToken);
            var res = await _http.SendAsync(req);
            if (!res.IsSuccessStatusCode) return null;

            var json = await res.Content.ReadAsStringAsync();
            using var doc = JsonDocument.Parse(json);
            if (doc.RootElement.ValueKind == JsonValueKind.Array && doc.RootElement.GetArrayLength() > 0)
            {
                var item = doc.RootElement[0];
                return new UserProfile
                {
                    Id = item.GetProperty("id").GetString() ?? session.UserId,
                    Name = item.GetProperty("name").GetString() ?? session.Name,
                };
            }
            return null;
        }
        catch
        {
            return null;
        }
    }

    private async Task SetSessionAsync(UserSession session)
    {
        CurrentSession = session;
        await _storage.SetItemAsync(SessionStorageKey, session);
        OnAuthStateChanged?.Invoke();
    }

    private static UserSession ParseSessionFromAuthResponse(JsonElement root, string? fallbackName)
    {
        var accessToken = root.GetProperty("access_token").GetString() ?? string.Empty;
        var refreshToken = root.TryGetProperty("refresh_token", out var rt) ? rt.GetString() ?? string.Empty : string.Empty;
        var expiresIn = root.TryGetProperty("expires_in", out var exp) ? exp.GetInt32() : 3600;

        var user = root.GetProperty("user");
        var userId = user.GetProperty("id").GetString() ?? string.Empty;
        var email = user.TryGetProperty("email", out var em) ? em.GetString() ?? string.Empty : string.Empty;

        var name = fallbackName ?? string.Empty;
        if (string.IsNullOrWhiteSpace(name) &&
            user.TryGetProperty("user_metadata", out var meta) &&
            meta.TryGetProperty("name", out var nm))
        {
            name = nm.GetString() ?? string.Empty;
        }
        if (string.IsNullOrWhiteSpace(name) && email.Contains('@'))
        {
            name = email.Split('@')[0];
        }

        return new UserSession
        {
            AccessToken = accessToken,
            RefreshToken = refreshToken,
            UserId = userId,
            Email = email,
            Name = name,
            ExpiresAt = DateTimeOffset.UtcNow.AddSeconds(expiresIn)
        };
    }

    private static string? ExtractSupabaseError(string body)
    {
        try
        {
            using var doc = JsonDocument.Parse(body);
            var root = doc.RootElement;
            if (root.TryGetProperty("msg", out var msg)) return msg.GetString();
            if (root.TryGetProperty("error_description", out var desc)) return desc.GetString();
            if (root.TryGetProperty("message", out var message)) return message.GetString();
            if (root.TryGetProperty("error", out var err) && err.ValueKind == JsonValueKind.String)
                return err.GetString();
        }
        catch { }
        return null;
    }
}

internal static class HttpResponseExtensions
{
    public static bool okStatusCode(this HttpResponseMessage res) => res.IsSuccessStatusCode;
}
