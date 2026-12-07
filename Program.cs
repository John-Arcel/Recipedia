using Microsoft.AspNetCore.Components.Web;
using Microsoft.AspNetCore.Components.WebAssembly.Hosting;
using Recipedia;
using Recipedia.Services;

var builder = WebAssemblyHostBuilder.CreateDefault(args);
builder.RootComponents.Add<App>("#app");
builder.RootComponents.Add<HeadOutlet>("head::after");

builder.Services.AddScoped(sp => new HttpClient { BaseAddress = new Uri(builder.HostEnvironment.BaseAddress) });
builder.Services.AddSingleton<SupabaseConfig>();
builder.Services.AddScoped<LocalStorageService>();
builder.Services.AddScoped<AuthService>();
builder.Services.AddSingleton<IngredientMatcherService>();
builder.Services.AddScoped<RecipeService>();
builder.Services.AddScoped<InventoryService>();
builder.Services.AddScoped<FavoriteService>();
builder.Services.AddSingleton<ToastService>();

var host = builder.Build();

try
{
    var auth = host.Services.GetRequiredService<AuthService>();
    await auth.InitializeAsync();
}
catch
{
    // Boot safely even if localStorage or network initialization fails
}

await host.RunAsync();