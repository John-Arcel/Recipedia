namespace Recipedia.Services;

public class SupabaseConfig
{
    public string Url { get; }
    public string AnonKey { get; }

    public bool IsConfigured =>
        !string.IsNullOrWhiteSpace(Url) &&
        !Url.Contains("YOUR_PROJECT_REF", StringComparison.OrdinalIgnoreCase) &&
        !string.IsNullOrWhiteSpace(AnonKey) &&
        !AnonKey.Contains("YOUR_SUPABASE_ANON_KEY", StringComparison.OrdinalIgnoreCase);

    public SupabaseConfig(IConfiguration configuration)
    {
        Url = (configuration["Supabase:Url"] ?? string.Empty).TrimEnd('/');
        AnonKey = configuration["Supabase:AnonKey"] ?? string.Empty;
    }
}
