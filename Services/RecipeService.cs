using System.Globalization;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Components.Forms;
using Recipedia.Models;

namespace Recipedia.Services;

public class RecipeService
{
    private readonly HttpClient _http;
    private readonly SupabaseConfig _config;
    private readonly AuthService _auth;

    public RecipeService(HttpClient http, SupabaseConfig config, AuthService auth)
    {
        _http = http;
        _config = config;
        _auth = auth;
    }

    public async Task<List<Recipe>> GetDiscoverRecipesAsync()
    {
        if (!_config.IsConfigured)
        {
            return GetEditorialSeedRecipes();
        }

        try
        {
            var url = $"{_config.Url}/rest/v1/recipes?is_public=eq.true&select=*,recipe_ingredients(*),recipe_steps(*)&order=created_at.desc";
            using var res = await SendWithOptionalAuthAsync(HttpMethod.Get, url);
            if (!res.IsSuccessStatusCode) return GetEditorialSeedRecipes();

            var json = await res.Content.ReadAsStringAsync();
            var list = ParseRecipesArray(json, _auth.CurrentSession?.UserId);
            return list.Count > 0 ? list : GetEditorialSeedRecipes();
        }
        catch
        {
            return GetEditorialSeedRecipes();
        }
    }

    public async Task<List<Recipe>> GetMyRecipesAsync()
    {
        if (!_config.IsConfigured) return [];
        if (!await _auth.EnsureValidSessionAsync() || _auth.CurrentSession is null) return [];

        var userId = _auth.CurrentSession.UserId;
        var url = $"{_config.Url}/rest/v1/recipes?user_id=eq.{Uri.EscapeDataString(userId)}&select=*,recipe_ingredients(*),recipe_steps(*)&order=created_at.desc";

        using var res = await SendWithAuthRetryAsync(() => BuildAuthorizedRequest(HttpMethod.Get, url));
        await EnsureSuccessWithMessageAsync(res, "Unable to load your recipes.");

        var json = await res.Content.ReadAsStringAsync();
        return ParseRecipesArray(json, userId);
    }

    public async Task<Recipe?> GetRecipeByIdAsync(string id)
    {
        if (string.IsNullOrWhiteSpace(id)) return null;

        if (!_config.IsConfigured)
        {
            return GetEditorialSeedRecipes().FirstOrDefault(r => r.Id == id);
        }

        try
        {
            if (_auth.IsAuthenticated)
            {
                await _auth.EnsureValidSessionAsync();
            }

            var url = $"{_config.Url}/rest/v1/recipes?id=eq.{Uri.EscapeDataString(id)}&select=*,recipe_ingredients(*),recipe_steps(*)";
            using var res = await SendWithOptionalAuthAsync(HttpMethod.Get, url);
            if (!res.IsSuccessStatusCode)
            {
                return GetEditorialSeedRecipes().FirstOrDefault(r => r.Id == id);
            }

            var json = await res.Content.ReadAsStringAsync();
            var list = ParseRecipesArray(json, _auth.CurrentSession?.UserId);
            return list.FirstOrDefault() ?? GetEditorialSeedRecipes().FirstOrDefault(r => r.Id == id);
        }
        catch
        {
            return GetEditorialSeedRecipes().FirstOrDefault(r => r.Id == id);
        }
    }

    public async Task<Recipe> SaveRecipeAsync(Recipe recipe, bool isUpdate = false)
    {
        if (!_config.IsConfigured)
            throw new InvalidOperationException("Supabase must be configured in wwwroot/appsettings.json before saving recipes.");
        if (!await _auth.EnsureValidSessionAsync() || _auth.CurrentSession is null)
            throw new InvalidOperationException("Your session has expired. Please sign in again.");

        var userId = _auth.CurrentSession.UserId;
        var recipeId = string.IsNullOrWhiteSpace(recipe.Id) ? Guid.NewGuid().ToString() : recipe.Id;

        if (isUpdate)
        {
            using var patchRes = await SendWithAuthRetryAsync(() =>
            {
                var req = BuildAuthorizedRequest(
                    HttpMethod.Patch,
                    $"{_config.Url}/rest/v1/recipes?id=eq.{Uri.EscapeDataString(recipeId)}&user_id=eq.{Uri.EscapeDataString(userId)}"
                );
                req.Content = JsonContent.Create(new
                {
                    title = recipe.Title.Trim(),
                    description = (recipe.Description ?? string.Empty).Trim(),
                    image_url = (recipe.ImageUrl ?? string.Empty).Trim(),
                    category = recipe.Category,
                    difficulty = recipe.Difficulty,
                    prep_time = Math.Max(0, recipe.PrepTime),
                    cook_time = Math.Max(0, recipe.CookTime),
                    servings = Math.Max(1, recipe.Servings),
                    calories = recipe.Calories,
                    source_url = string.IsNullOrWhiteSpace(recipe.SourceUrl) ? null : recipe.SourceUrl.Trim(),
                    updated_at = DateTimeOffset.UtcNow
                });
                return req;
            });
            await EnsureSuccessWithMessageAsync(patchRes, "Unable to update recipe.");
            await DeleteChildrenAsync(recipeId);
        }
        else
        {
            using var insertRes = await SendWithAuthRetryAsync(() =>
            {
                var req = BuildAuthorizedRequest(HttpMethod.Post, $"{_config.Url}/rest/v1/recipes");
                req.Headers.Add("Prefer", "return=representation");
                req.Content = JsonContent.Create(new
                {
                    id = recipeId,
                    user_id = userId,
                    is_public = false,
                    title = recipe.Title.Trim(),
                    description = (recipe.Description ?? string.Empty).Trim(),
                    image_url = (recipe.ImageUrl ?? string.Empty).Trim(),
                    category = recipe.Category,
                    difficulty = recipe.Difficulty,
                    prep_time = Math.Max(0, recipe.PrepTime),
                    cook_time = Math.Max(0, recipe.CookTime),
                    servings = Math.Max(1, recipe.Servings),
                    calories = recipe.Calories,
                    source_url = string.IsNullOrWhiteSpace(recipe.SourceUrl) ? null : recipe.SourceUrl.Trim()
                });
                return req;
            });
            await EnsureSuccessWithMessageAsync(insertRes, "Unable to save recipe.");
        }

        if (recipe.Ingredients.Count > 0)
        {
            var ingPayload = recipe.Ingredients.Select((ing, idx) => new
            {
                recipe_id = recipeId,
                ingredient_name = ing.IngredientName.Trim(),
                quantity = Math.Max(0m, ing.Quantity),
                unit = (ing.Unit ?? string.Empty).Trim(),
                is_optional = ing.IsOptional,
                sort_order = idx
            }).ToList();

            using var ingRes = await SendWithAuthRetryAsync(() =>
            {
                var req = BuildAuthorizedRequest(HttpMethod.Post, $"{_config.Url}/rest/v1/recipe_ingredients");
                req.Content = JsonContent.Create(ingPayload);
                return req;
            });
            await EnsureSuccessWithMessageAsync(ingRes, "Unable to save recipe ingredients.");
        }

        if (recipe.Steps.Count > 0)
        {
            var stepPayload = recipe.Steps.Select((st, idx) => new
            {
                recipe_id = recipeId,
                step_number = idx + 1,
                instruction = st.Instruction.Trim()
            }).ToList();

            using var stepRes = await SendWithAuthRetryAsync(() =>
            {
                var req = BuildAuthorizedRequest(HttpMethod.Post, $"{_config.Url}/rest/v1/recipe_steps");
                req.Content = JsonContent.Create(stepPayload);
                return req;
            });
            await EnsureSuccessWithMessageAsync(stepRes, "Unable to save recipe steps.");
        }

        var reloaded = await GetRecipeByIdAsync(recipeId);
        if (reloaded is not null) return reloaded;

        recipe.Id = recipeId;
        recipe.UserId = userId;
        recipe.IsOwner = true;
        return recipe;
    }

    public async Task DeleteRecipeAsync(string recipeId)
    {
        if (!_config.IsConfigured)
            throw new InvalidOperationException("Supabase is not configured.");
        if (!await _auth.EnsureValidSessionAsync() || _auth.CurrentSession is null)
            throw new InvalidOperationException("Your session has expired. Please sign in again.");

        var userId = _auth.CurrentSession.UserId;
        using var res = await SendWithAuthRetryAsync(() => BuildAuthorizedRequest(
            HttpMethod.Delete,
            $"{_config.Url}/rest/v1/recipes?id=eq.{Uri.EscapeDataString(recipeId)}&user_id=eq.{Uri.EscapeDataString(userId)}"
        ));
        await EnsureSuccessWithMessageAsync(res, "Unable to delete recipe.");
    }

    public async Task<Recipe> CloneToMyCookbookAsync(Recipe source)
    {
        var copy = new Recipe
        {
            Id = Guid.NewGuid().ToString(),
            Title = source.Title,
            Description = source.Description,
            ImageUrl = source.ImageUrl,
            Category = source.Category,
            Difficulty = source.Difficulty,
            PrepTime = source.PrepTime,
            CookTime = source.CookTime,
            Servings = source.Servings,
            Calories = source.Calories,
            SourceUrl = source.SourceUrl,
            Ingredients = source.Ingredients.Select(i => new RecipeIngredient
            {
                IngredientName = i.IngredientName,
                Quantity = i.Quantity,
                Unit = i.Unit,
                IsOptional = i.IsOptional
            }).ToList(),
            Steps = source.Steps.OrderBy(s => s.StepNumber).Select((s, idx) => new RecipeStep
            {
                StepNumber = idx + 1,
                Instruction = s.Instruction
            }).ToList()
        };

        return await SaveRecipeAsync(copy, isUpdate: false);
    }

    public async Task<string> UploadRecipeImageAsync(IBrowserFile file)
    {
        if (!_config.IsConfigured)
            throw new InvalidOperationException("Supabase must be configured before uploading images.");
        if (!await _auth.EnsureValidSessionAsync() || _auth.CurrentSession is null)
            throw new InvalidOperationException("Your session has expired. Please sign in again.");
        if (file.Size > 5 * 1024 * 1024)
            throw new InvalidOperationException("Image must be 5 MB or smaller.");

        var ext = Path.GetExtension(file.Name).ToLowerInvariant();
        if (ext is not (".jpg" or ".jpeg" or ".png" or ".webp"))
            throw new InvalidOperationException("Only JPEG, PNG, and WebP images are supported.");

        var contentType = !string.IsNullOrWhiteSpace(file.ContentType)
            ? file.ContentType
            : ext switch
            {
                ".png" => "image/png",
                ".webp" => "image/webp",
                _ => "image/jpeg"
            };

        var objectPath = $"{_auth.CurrentSession.UserId}/{Guid.NewGuid()}{ext}";
        var uploadUrl = $"{_config.Url}/storage/v1/object/recipe-images/{objectPath}";

        await using var stream = file.OpenReadStream(5 * 1024 * 1024);
        using var ms = new MemoryStream();
        await stream.CopyToAsync(ms);
        var bytes = ms.ToArray();

        using var res = await SendWithAuthRetryAsync(() =>
        {
            var req = BuildAuthorizedRequest(HttpMethod.Post, uploadUrl);
            var content = new ByteArrayContent(bytes);
            content.Headers.ContentType = new MediaTypeHeaderValue(contentType);
            req.Content = content;
            return req;
        });
        await EnsureSuccessWithMessageAsync(res, "Failed to upload image.");

        return $"{_config.Url}/storage/v1/object/public/recipe-images/{objectPath}";
    }

    public async Task<(ImportedRecipeDraft? Draft, string? Error)> ImportFromUrlAsync(string targetUrl)
    {
        if (!_config.IsConfigured)
            return (null, "Supabase must be configured in wwwroot/appsettings.json to import recipes.");
        if (!await _auth.EnsureValidSessionAsync() || _auth.CurrentSession is null)
            return (null, "Your session has expired. Please sign in again.");

        try
        {
            using var res = await SendWithAuthRetryAsync(() =>
            {
                var req = BuildAuthorizedRequest(HttpMethod.Post, $"{_config.Url}/functions/v1/import-recipe");
                req.Content = JsonContent.Create(new { url = targetUrl.Trim() });
                return req;
            });

            var body = await res.Content.ReadAsStringAsync();
            if (string.IsNullOrWhiteSpace(body))
            {
                return (null, "The importer returned an empty response. You can enter the recipe manually.");
            }

            JsonDocument doc;
            try
            {
                doc = JsonDocument.Parse(body);
            }
            catch
            {
                return (null, $"Unable to extract recipe from URL (status {(int)res.StatusCode}).");
            }

            using (doc)
            {
                var root = doc.RootElement;
                if (!res.IsSuccessStatusCode)
                {
                    var err = GetString(root, "error", null)
                              ?? GetString(root, "message", null)
                              ?? "Unable to extract recipe from URL.";
                    return (null, err);
                }

                var draft = new ImportedRecipeDraft
                {
                    Title = GetString(root, "title", "Imported Recipe") ?? "Imported Recipe",
                    Description = GetString(root, "description", string.Empty) ?? string.Empty,
                    ImageUrl = GetString(root, "imageUrl", string.Empty) ?? string.Empty,
                    PrepTime = Math.Max(0, GetInt(root, "prepTime", 15)),
                    CookTime = Math.Max(0, GetInt(root, "cookTime", 25)),
                    Servings = Math.Max(1, GetInt(root, "servings", 4)),
                    Calories = GetNullableInt(root, "calories"),
                    SourceUrl = GetString(root, "sourceUrl", targetUrl) ?? targetUrl,
                    Category = MapCategory(GetString(root, "category", null)),
                    Difficulty = "Medium"
                };

                if (root.TryGetProperty("rawIngredients", out var ings) && ings.ValueKind == JsonValueKind.Array)
                {
                    foreach (var item in ings.EnumerateArray())
                    {
                        var text = item.ValueKind == JsonValueKind.String ? item.GetString() : item.ToString();
                        if (!string.IsNullOrWhiteSpace(text))
                            draft.Ingredients.Add(new RecipeIngredient { IngredientName = text.Trim(), Quantity = 1, Unit = "pieces" });
                    }
                }
                if (draft.Ingredients.Count == 0) draft.Ingredients.Add(new RecipeIngredient());

                if (root.TryGetProperty("rawSteps", out var steps) && steps.ValueKind == JsonValueKind.Array)
                {
                    int stepNum = 1;
                    foreach (var item in steps.EnumerateArray())
                    {
                        var text = item.ValueKind == JsonValueKind.String ? item.GetString() : item.ToString();
                        if (!string.IsNullOrWhiteSpace(text))
                            draft.Steps.Add(new RecipeStep { StepNumber = stepNum++, Instruction = text.Trim() });
                    }
                }
                if (draft.Steps.Count == 0) draft.Steps.Add(new RecipeStep());

                return (draft, null);
            }
        }
        catch (Exception ex)
        {
            return (null, $"Import failed: {ex.Message}");
        }
    }

    private async Task DeleteChildrenAsync(string recipeId)
    {
        using var ingRes = await SendWithAuthRetryAsync(() =>
            BuildAuthorizedRequest(HttpMethod.Delete, $"{_config.Url}/rest/v1/recipe_ingredients?recipe_id=eq.{Uri.EscapeDataString(recipeId)}"));
        await EnsureSuccessWithMessageAsync(ingRes, "Unable to update recipe ingredients.");

        using var stepRes = await SendWithAuthRetryAsync(() =>
            BuildAuthorizedRequest(HttpMethod.Delete, $"{_config.Url}/rest/v1/recipe_steps?recipe_id=eq.{Uri.EscapeDataString(recipeId)}"));
        await EnsureSuccessWithMessageAsync(stepRes, "Unable to update recipe steps.");
    }

    private async Task<HttpResponseMessage> SendWithOptionalAuthAsync(HttpMethod method, string url)
    {
        using var req = BuildAuthorizedRequest(method, url);
        var res = await _http.SendAsync(req);
        if (res.StatusCode == HttpStatusCode.Unauthorized && _auth.IsAuthenticated && await _auth.ForceRefreshSessionAsync())
        {
            res.Dispose();
            using var retryReq = BuildAuthorizedRequest(method, url);
            return await _http.SendAsync(retryReq);
        }
        return res;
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

    private HttpRequestMessage BuildAuthorizedRequest(HttpMethod method, string url)
    {
        var req = new HttpRequestMessage(method, url);
        req.Headers.Add("apikey", _config.AnonKey);
        var token = _auth.CurrentSession?.AccessToken;
        if (string.IsNullOrWhiteSpace(token)) token = _config.AnonKey;
        req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return req;
    }

    private static async Task EnsureSuccessWithMessageAsync(HttpResponseMessage res, string fallback)
    {
        if (res.IsSuccessStatusCode) return;
        var body = await res.Content.ReadAsStringAsync();
        var detail = ExtractApiError(body);
        throw new InvalidOperationException(detail ?? $"{fallback} ({(int)res.StatusCode})");
    }

    private static string? ExtractApiError(string body)
    {
        if (string.IsNullOrWhiteSpace(body)) return null;
        try
        {
            using var doc = JsonDocument.Parse(body);
            var root = doc.RootElement;
            if (root.ValueKind != JsonValueKind.Object) return null;
            return GetString(root, "message", null)
                   ?? GetString(root, "error_description", null)
                   ?? GetString(root, "error", null)
                   ?? GetString(root, "hint", null);
        }
        catch
        {
            return null;
        }
    }

    private static string MapCategory(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return "Dinner";
        foreach (var cat in RecipeTaxonomy.Categories)
        {
            if (raw.Contains(cat, StringComparison.OrdinalIgnoreCase)) return cat;
        }
        return "Dinner";
    }

    private static List<Recipe> ParseRecipesArray(string json, string? currentUserId)
    {
        var results = new List<Recipe>();
        if (string.IsNullOrWhiteSpace(json)) return results;

        using var doc = JsonDocument.Parse(json);
        if (doc.RootElement.ValueKind != JsonValueKind.Array) return results;

        foreach (var el in doc.RootElement.EnumerateArray())
        {
            if (el.ValueKind != JsonValueKind.Object) continue;

            var id = GetString(el, "id", string.Empty) ?? string.Empty;
            if (string.IsNullOrWhiteSpace(id)) continue;

            var userId = GetString(el, "user_id", null);
            var r = new Recipe
            {
                Id = id,
                UserId = userId,
                IsPublic = GetBool(el, "is_public"),
                Title = GetString(el, "title", "Untitled Recipe") ?? "Untitled Recipe",
                Description = GetString(el, "description", string.Empty) ?? string.Empty,
                ImageUrl = GetString(el, "image_url", string.Empty) ?? string.Empty,
                Category = GetString(el, "category", "Dinner") ?? "Dinner",
                Difficulty = GetString(el, "difficulty", "Easy") ?? "Easy",
                PrepTime = Math.Max(0, GetInt(el, "prep_time", 0)),
                CookTime = Math.Max(0, GetInt(el, "cook_time", 0)),
                Servings = Math.Max(1, GetInt(el, "servings", 4)),
                Calories = GetNullableInt(el, "calories"),
                SourceUrl = GetString(el, "source_url", null),
                CreatedAt = GetDateTimeOffset(el, "created_at"),
                UpdatedAt = GetDateTimeOffset(el, "updated_at"),
                IsOwner = !string.IsNullOrEmpty(currentUserId) && userId == currentUserId
            };

            if (el.TryGetProperty("recipe_ingredients", out var ings) && ings.ValueKind == JsonValueKind.Array)
            {
                foreach (var ing in ings.EnumerateArray())
                {
                    if (ing.ValueKind != JsonValueKind.Object) continue;
                    var ingName = GetString(ing, "ingredient_name", string.Empty) ?? string.Empty;
                    if (string.IsNullOrWhiteSpace(ingName)) continue;

                    r.Ingredients.Add(new RecipeIngredient
                    {
                        Id = GetString(ing, "id", Guid.NewGuid().ToString()) ?? Guid.NewGuid().ToString(),
                        RecipeId = r.Id,
                        IngredientName = ingName,
                        Quantity = GetDecimal(ing, "quantity", 1m),
                        Unit = GetString(ing, "unit", string.Empty) ?? string.Empty,
                        IsOptional = GetBool(ing, "is_optional")
                    });
                }
            }

            if (el.TryGetProperty("recipe_steps", out var steps) && steps.ValueKind == JsonValueKind.Array)
            {
                var parsedSteps = new List<RecipeStep>();
                foreach (var st in steps.EnumerateArray())
                {
                    if (st.ValueKind != JsonValueKind.Object) continue;
                    var instruction = GetString(st, "instruction", string.Empty) ?? string.Empty;
                    if (string.IsNullOrWhiteSpace(instruction)) continue;

                    parsedSteps.Add(new RecipeStep
                    {
                        Id = GetString(st, "id", Guid.NewGuid().ToString()) ?? Guid.NewGuid().ToString(),
                        RecipeId = r.Id,
                        StepNumber = Math.Max(1, GetInt(st, "step_number", parsedSteps.Count + 1)),
                        Instruction = instruction
                    });
                }

                r.Steps = parsedSteps.OrderBy(s => s.StepNumber).ToList();
            }

            results.Add(r);
        }

        return results;
    }

    private static string? GetString(JsonElement el, string prop, string? fallback)
    {
        if (!el.TryGetProperty(prop, out var val)) return fallback;
        return val.ValueKind switch
        {
            JsonValueKind.String => val.GetString() ?? fallback,
            JsonValueKind.Null or JsonValueKind.Undefined => fallback,
            _ => val.ToString()
        };
    }

    private static bool GetBool(JsonElement el, string prop)
    {
        if (!el.TryGetProperty(prop, out var val)) return false;
        return val.ValueKind switch
        {
            JsonValueKind.True => true,
            JsonValueKind.False => false,
            JsonValueKind.String => bool.TryParse(val.GetString(), out var b) && b,
            _ => false
        };
    }

    private static int GetInt(JsonElement el, string prop, int fallback)
    {
        if (!el.TryGetProperty(prop, out var val)) return fallback;
        if (val.ValueKind == JsonValueKind.Number)
        {
            if (val.TryGetInt32(out var i)) return i;
            if (val.TryGetDouble(out var d)) return (int)Math.Round(d);
        }
        if (val.ValueKind == JsonValueKind.String && int.TryParse(val.GetString(), NumberStyles.Any, CultureInfo.InvariantCulture, out var parsed))
        {
            return parsed;
        }
        return fallback;
    }

    private static int? GetNullableInt(JsonElement el, string prop)
    {
        if (!el.TryGetProperty(prop, out var val) || val.ValueKind is JsonValueKind.Null or JsonValueKind.Undefined)
            return null;
        if (val.ValueKind == JsonValueKind.Number)
        {
            if (val.TryGetInt32(out var i)) return i;
            if (val.TryGetDouble(out var d)) return (int)Math.Round(d);
        }
        if (val.ValueKind == JsonValueKind.String && int.TryParse(val.GetString(), NumberStyles.Any, CultureInfo.InvariantCulture, out var parsed))
            return parsed;
        return null;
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

    public static List<Recipe> GetEditorialSeedRecipes() =>
    [
        new Recipe
        {
            Id = "pub-blistered-tomato-pappardelle",
            IsPublic = true,
            Title = "Blistered Cherry Tomato & Basil Pappardelle",
            Description = "Silky ribbons of fresh egg pappardelle tossed in sweet, jammy blistered cherry tomatoes, fragrant garlic olive oil, torn sweet basil, and aged Parmigiano-Reggiano.",
            ImageUrl = "images/hero_culinary_table.jpg",
            Category = "Main Courses",
            Difficulty = "Easy",
            PrepTime = 10,
            CookTime = 20,
            Servings = 4,
            Calories = 520,
            Ingredients =
            [
                new() { IngredientName = "pappardelle pasta", Quantity = 400, Unit = "g" },
                new() { IngredientName = "cherry tomatoes", Quantity = 500, Unit = "g" },
                new() { IngredientName = "olive oil", Quantity = 3, Unit = "tbsp" },
                new() { IngredientName = "garlic", Quantity = 3, Unit = "cloves" },
                new() { IngredientName = "parmesan cheese", Quantity = 60, Unit = "g" },
                new() { IngredientName = "fresh basil", Quantity = 1, Unit = "bunch", IsOptional = true },
                new() { IngredientName = "salt", Quantity = 1, Unit = "tsp" }
            ],
            Steps =
            [
                new() { StepNumber = 1, Instruction = "Bring a large pot of salted water to a rolling boil over high heat." },
                new() { StepNumber = 2, Instruction = "Warm olive oil in a wide skillet and blister whole cherry tomatoes for 4 minutes." },
                new() { StepNumber = 3, Instruction = "Add sliced garlic and salt, gently pressing half the tomatoes to release their juices." },
                new() { StepNumber = 4, Instruction = "Cook pappardelle until al dente, reserving half a cup of pasta water." },
                new() { StepNumber = 5, Instruction = "Toss pasta in the tomato skillet with parmesan and a splash of pasta water until glossy, finishing with basil." }
            ]
        },
        new Recipe
        {
            Id = "pub-spiced-skillet-shakshuka",
            IsPublic = true,
            Title = "Spiced Skillet Shakshuka with Feta",
            Description = "Farm eggs gently poached in a smoky cumin and paprika tomato-pepper ragout, topped with crumbled feta and fresh cilantro alongside charred sourdough.",
            ImageUrl = "images/recipe_shakshuka_skillet.jpg",
            Category = "Breakfast",
            Difficulty = "Easy",
            PrepTime = 10,
            CookTime = 22,
            Servings = 4,
            Calories = 340,
            Ingredients =
            [
                new() { IngredientName = "eggs", Quantity = 4, Unit = "pieces" },
                new() { IngredientName = "tomatoes", Quantity = 600, Unit = "g" },
                new() { IngredientName = "red bell pepper", Quantity = 1, Unit = "pieces" },
                new() { IngredientName = "yellow onion", Quantity = 1, Unit = "pieces" },
                new() { IngredientName = "garlic", Quantity = 2, Unit = "cloves" },
                new() { IngredientName = "olive oil", Quantity = 2, Unit = "tbsp" },
                new() { IngredientName = "feta cheese", Quantity = 75, Unit = "g", IsOptional = true }
            ],
            Steps =
            [
                new() { StepNumber = 1, Instruction = "Saute diced onion and red bell pepper in olive oil for 6 minutes." },
                new() { StepNumber = 2, Instruction = "Stir in garlic, cumin, and paprika until fragrant." },
                new() { StepNumber = 3, Instruction = "Add tomatoes and simmer 10 minutes into a thick ragout." },
                new() { StepNumber = 4, Instruction = "Create four wells, crack in the eggs, cover, and poach 5 to 7 minutes until whites set." }
            ]
        },
        new Recipe
        {
            Id = "pub-herb-roast-chicken",
            IsPublic = true,
            Title = "Thyme & Charred Lemon Roast Chicken Thighs",
            Description = "Crisp-skinned bone-in chicken thighs roasted with caramelized shallots, whole garlic cloves, and charred lemon halves.",
            ImageUrl = "images/recipe_herb_roast_chicken.jpg",
            Category = "Dinner",
            Difficulty = "Medium",
            PrepTime = 15,
            CookTime = 40,
            Servings = 4,
            Calories = 485,
            Ingredients =
            [
                new() { IngredientName = "chicken thighs", Quantity = 800, Unit = "g" },
                new() { IngredientName = "shallots", Quantity = 4, Unit = "pieces" },
                new() { IngredientName = "lemon", Quantity = 1, Unit = "pieces" },
                new() { IngredientName = "garlic", Quantity = 4, Unit = "cloves" },
                new() { IngredientName = "olive oil", Quantity = 2, Unit = "tbsp" },
                new() { IngredientName = "fresh thyme", Quantity = 1, Unit = "bunch", IsOptional = true }
            ],
            Steps =
            [
                new() { StepNumber = 1, Instruction = "Preheat oven to 210°C (410°F) and pat chicken thighs dry." },
                new() { StepNumber = 2, Instruction = "Arrange chicken, halved shallots, garlic, and halved lemon in a baking dish with olive oil." },
                new() { StepNumber = 3, Instruction = "Roast uncovered for 40 minutes until skin is crisp and golden, then squeeze roasted lemon juice over top." }
            ]
        },
        new Recipe
        {
            Id = "pub-matcha-mille-crepe",
            IsPublic = true,
            Title = "Ceremonial Matcha Mille Crêpe Cake",
            Description = "Delicate vanilla crêpes layered with whipped matcha cream and finished with fresh raspberries.",
            ImageUrl = "images/recipe_matcha_crepe_cake.jpg",
            Category = "Desserts",
            Difficulty = "Hard",
            PrepTime = 45,
            CookTime = 30,
            Servings = 8,
            Calories = 390,
            Ingredients =
            [
                new() { IngredientName = "flour", Quantity = 2, Unit = "cups" },
                new() { IngredientName = "eggs", Quantity = 4, Unit = "pieces" },
                new() { IngredientName = "milk", Quantity = 500, Unit = "ml" },
                new() { IngredientName = "sugar", Quantity = 100, Unit = "g" },
                new() { IngredientName = "butter", Quantity = 3, Unit = "tbsp" },
                new() { IngredientName = "heavy cream", Quantity = 400, Unit = "ml" },
                new() { IngredientName = "matcha powder", Quantity = 2, Unit = "tbsp" }
            ],
            Steps =
            [
                new() { StepNumber = 1, Instruction = "Whisk eggs, sugar, flour, melted butter, and milk into a smooth batter and chill 30 minutes." },
                new() { StepNumber = 2, Instruction = "Cook thin crêpes in a buttered skillet and cool completely." },
                new() { StepNumber = 3, Instruction = "Whip heavy cream with sifted matcha powder and layer evenly between cooled crêpes." },
                new() { StepNumber = 4, Instruction = "Chill 2 hours before dusting with matcha and fresh raspberries." }
            ]
        },
        new Recipe
        {
            Id = "pub-citrus-salmon-farro",
            IsPublic = true,
            Title = "Crispy-Skin Salmon & Blood Orange Farro Bowl",
            Description = "Pan-seared salmon with crisp skin served over warm herbed farro, shaved fennel, ruby orange segments, and avocado.",
            ImageUrl = "images/recipe_citrus_salmon_bowl.jpg",
            Category = "Lunch",
            Difficulty = "Medium",
            PrepTime = 15,
            CookTime = 20,
            Servings = 2,
            Calories = 560,
            Ingredients =
            [
                new() { IngredientName = "salmon fillet", Quantity = 300, Unit = "g" },
                new() { IngredientName = "farro", Quantity = 1, Unit = "cups" },
                new() { IngredientName = "orange", Quantity = 1, Unit = "pieces" },
                new() { IngredientName = "avocado", Quantity = 1, Unit = "pieces" },
                new() { IngredientName = "olive oil", Quantity = 2, Unit = "tbsp" }
            ],
            Steps =
            [
                new() { StepNumber = 1, Instruction = "Simmer farro in salted water for 18 minutes until tender and drain." },
                new() { StepNumber = 2, Instruction = "Sear salmon skin-side down in olive oil for 5 minutes until crisp, then flip for 2 minutes." },
                new() { StepNumber = 3, Instruction = "Assemble bowls with warm farro, segmented orange, sliced avocado, and salmon." }
            ]
        },
        new Recipe
        {
            Id = "pub-sourdough-pancakes",
            IsPublic = true,
            Title = "Cultured Butter Sourdough Pancakes",
            Description = "Fluffy golden griddle pancakes stacked with cultured butter, fresh blackberries, and pure maple syrup.",
            ImageUrl = "images/recipe_sourdough_pancakes.jpg",
            Category = "Breakfast",
            Difficulty = "Easy",
            PrepTime = 10,
            CookTime = 15,
            Servings = 4,
            Calories = 410,
            Ingredients =
            [
                new() { IngredientName = "flour", Quantity = 2, Unit = "cups" },
                new() { IngredientName = "eggs", Quantity = 2, Unit = "pieces" },
                new() { IngredientName = "milk", Quantity = 300, Unit = "ml" },
                new() { IngredientName = "sugar", Quantity = 2, Unit = "tbsp" },
                new() { IngredientName = "butter", Quantity = 3, Unit = "tbsp" },
                new() { IngredientName = "baking powder", Quantity = 2, Unit = "tsp" }
            ],
            Steps =
            [
                new() { StepNumber = 1, Instruction = "Whisk flour, sugar, baking powder, and salt in a mixing bowl." },
                new() { StepNumber = 2, Instruction = "Fold in whisked eggs, milk, and melted butter until just combined." },
                new() { StepNumber = 3, Instruction = "Griddle 1/3 cup portions until bubbly and golden on both sides." }
            ]
        }
    ];
}