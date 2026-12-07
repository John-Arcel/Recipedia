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
    private readonly SemaphoreSlim _refreshLock = new(1, 1);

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
                else if (!string.IsNullOrWhiteSpace(saved.RefreshToken) && _config.IsConfigured)
                {
                    await RefreshSessionInternalAsync(saved.RefreshToken, saved.Name);
                }
                else
                {
                    await SafeRemoveStorageAsync();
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

    public async Task<bool> EnsureValidSessionAsync()
    {
        if (CurrentSession is null || string.IsNullOrWhiteSpace(CurrentSession.AccessToken))
            return false;

        if (CurrentSession.ExpiresAt > DateTimeOffset.UtcNow.AddMinutes(1))
            return true;

        if (string.IsNullOrWhiteSpace(CurrentSession.RefreshToken) || !_config.IsConfigured)
        {
            await ClearSessionAsync();
            return false;
        }

        await _refreshLock.WaitAsync();
        try
        {
            if (CurrentSession is null) return false;
            if (CurrentSession.ExpiresAt > DateTimeOffset.UtcNow.AddMinutes(1)) return true;

            return await RefreshSessionInternalAsync(CurrentSession.RefreshToken, CurrentSession.Name);
        }
        finally
        {
            _refreshLock.Release();
        }
    }

    public async Task<bool> ForceRefreshSessionAsync()
    {
        if (CurrentSession is null || string.IsNullOrWhiteSpace(CurrentSession.RefreshToken) || !_config.IsConfigured)
            return false;

        await _refreshLock.WaitAsync();
        try
        {
            if (CurrentSession is null || string.IsNullOrWhiteSpace(CurrentSession.RefreshToken))
                return false;

            return await RefreshSessionInternalAsync(CurrentSession.RefreshToken, CurrentSession.Name);
        }
        finally
        {
            _refreshLock.Release();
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

            if (!res.IsSuccessStatusCode)
            {
                return (false, ExtractSupabaseError(body) ?? "Unable to register account.");
            }

            if (string.IsNullOrWhiteSpace(body))
                return (false, "Received an empty response from authentication service.");

            using var doc = JsonDocument.Parse(body);
            var root = doc.RootElement;

            if (!root.TryGetProperty("access_token", out var tokenProp) ||
                tokenProp.ValueKind != JsonValueKind.String ||
                string.IsNullOrWhiteSpace(tokenProp.GetString()))
            {
                return (false, "Unable to complete sign up. Please check your account settings and try again.");
            }

            var session = ParseSessionFromAuthResponse(root, name.Trim());
            if (session is null)
                return (false, "Unable to read session details.");

            await SetSessionAsync(session);
            await TryEnsureProfileAsync(session);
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

            if (!res.IsSuccessStatusCode)
            {
                return (false, ExtractSupabaseError(body) ?? "Invalid email address or password.");
            }

            if (string.IsNullOrWhiteSpace(body))
                return (false, "Unable to sign in right now.");

            using var doc = JsonDocument.Parse(body);
            var session = ParseSessionFromAuthResponse(doc.RootElement, null);
            if (session is null)
                return (false, "Unable to read session details.");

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

        await ClearSessionAsync();
    }

    public async Task<(bool Success, string? Error)> UpdateProfileNameAsync(string newName)
    {
        if (!_config.IsConfigured)
            return (false, "Supabase is not configured.");
        if (!await EnsureValidSessionAsync() || CurrentSession is null)
            return (false, "Your session has expired. Please sign in again.");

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

    private async Task<bool> RefreshSessionInternalAsync(string refreshToken, string? fallbackName)
    {
        try
        {
            using var req = new HttpRequestMessage(HttpMethod.Post, $"{_config.Url}/auth/v1/token?grant_type=refresh_token");
            req.Headers.Add("apikey", _config.AnonKey);
            req.Content = JsonContent.Create(new { refresh_token = refreshToken });

            var res = await _http.SendAsync(req);
            if (!res.IsSuccessStatusCode)
            {
                await ClearSessionAsync();
                return false;
            }

            var body = await res.Content.ReadAsStringAsync();
            if (string.IsNullOrWhiteSpace(body))
            {
                await ClearSessionAsync();
                return false;
            }

            using var doc = JsonDocument.Parse(body);
            var session = ParseSessionFromAuthResponse(doc.RootElement, fallbackName);
            if (session is null)
            {
                await ClearSessionAsync();
                return false;
            }

            await SetSessionAsync(session);
            return true;
        }
        catch
        {
            await ClearSessionAsync();
            return false;
        }
    }

    private async Task TryEnsureProfileAsync(UserSession session)
    {
        try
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
        catch
        {
            // Trigger on auth.users already handles profile creation
        }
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
                var id = item.TryGetProperty("id", out var idEl) && idEl.ValueKind == JsonValueKind.String
                    ? idEl.GetString()
                    : null;
                var name = item.TryGetProperty("name", out var nameEl) && nameEl.ValueKind == JsonValueKind.String
                    ? nameEl.GetString()
                    : null;

                return new UserProfile
                {
                    Id = id ?? session.UserId,
                    Name = name ?? session.Name,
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
        try
        {
            await _storage.SetItemAsync(SessionStorageKey, session);
        }
        catch
        {
            // Continue in memory if storage fails
        }
        OnAuthStateChanged?.Invoke();
    }

    private async Task ClearSessionAsync()
    {
        CurrentSession = null;
        await SafeRemoveStorageAsync();
        OnAuthStateChanged?.Invoke();
    }

    private async Task SafeRemoveStorageAsync()
    {
        try
        {
            await _storage.RemoveItemAsync(SessionStorageKey);
        }
        catch
        {
            // Ignore storage errors
        }
    }

    private static UserSession? ParseSessionFromAuthResponse(JsonElement root, string? fallbackName)
    {
        if (!root.TryGetProperty("access_token", out var atEl) || atEl.ValueKind != JsonValueKind.String)
            return null;
        var accessToken = atEl.GetString() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(accessToken))
            return null;

        var refreshToken = root.TryGetProperty("refresh_token", out var rt) && rt.ValueKind == JsonValueKind.String
            ? rt.GetString() ?? string.Empty
            : string.Empty;

        var expiresIn = 3600;
        if (root.TryGetProperty("expires_in", out var exp) && exp.ValueKind == JsonValueKind.Number && exp.TryGetInt32(out var expSec))
            expiresIn = expSec;

        if (!root.TryGetProperty("user", out var user) || user.ValueKind != JsonValueKind.Object)
            return null;

        var userId = user.TryGetProperty("id", out var uid) && uid.ValueKind == JsonValueKind.String
            ? uid.GetString() ?? string.Empty
            : string.Empty;
        if (string.IsNullOrWhiteSpace(userId))
            return null;

        var email = user.TryGetProperty("email", out var em) && em.ValueKind == JsonValueKind.String
            ? em.GetString() ?? string.Empty
            : string.Empty;

        var name = fallbackName ?? string.Empty;
        if (string.IsNullOrWhiteSpace(name) &&
            user.TryGetProperty("user_metadata", out var meta) &&
            meta.ValueKind == JsonValueKind.Object &&
            meta.TryGetProperty("name", out var nm) &&
            nm.ValueKind == JsonValueKind.String)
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
        if (string.IsNullOrWhiteSpace(body)) return null;
        try
        {
            using var doc = JsonDocument.Parse(body);
            var root = doc.RootElement;
            if (root.ValueKind != JsonValueKind.Object) return null;
            if (root.TryGetProperty("msg", out var msg) && msg.ValueKind == JsonValueKind.String) return msg.GetString();
            if (root.TryGetProperty("error_description", out var desc) && desc.ValueKind == JsonValueKind.String) return desc.GetString();
            if (root.TryGetProperty("message", out var message) && message.ValueKind == JsonValueKind.String) return message.GetString();
            if (root.TryGetProperty("error", out var err) && err.ValueKind == JsonValueKind.String) return err.GetString();
        }
        catch { }
        return null;
    }
}