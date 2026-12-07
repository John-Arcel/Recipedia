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
            using var req = BuildAuthorizedRequest(HttpMethod.Get, url);
            var res = await _http.SendAsync(req);
            if (!res.IsSuccessStatusCode) return GetEditorialSeedRecipes();

            var json = await res.Content.ReadAsStringAsync();
            var list = ParseRecipesArray(json, null);
            return list.Count > 0 ? list : GetEditorialSeedRecipes();
        }
        catch
        {
            return GetEditorialSeedRecipes();
        }
    }

    public async Task<List<Recipe>> GetMyRecipesAsync()
    {
        if (!_config.IsConfigured || _auth.CurrentSession is null) return [];

        var userId = _auth.CurrentSession.UserId;
        var url = $"{_config.Url}/rest/v1/recipes?user_id=eq.{Uri.EscapeDataString(userId)}&select=*,recipe_ingredients(*),recipe_steps(*)&order=created_at.desc";
        using var req = BuildAuthorizedRequest(HttpMethod.Get, url);
        var res = await _http.SendAsync(req);
        res.EnsureSuccessStatusCode();

        var json = await res.Content.ReadAsStringAsync();
        return ParseRecipesArray(json, userId);
    }

    public async Task<Recipe?> GetRecipeByIdAsync(string id)
    {
        if (!_config.IsConfigured)
        {
            return GetEditorialSeedRecipes().FirstOrDefault(r => r.Id == id);
        }

        var url = $"{_config.Url}/rest/v1/recipes?id=eq.{Uri.EscapeDataString(id)}&select=*,recipe_ingredients(*),recipe_steps(*)";
        using var req = BuildAuthorizedRequest(HttpMethod.Get, url);
        var res = await _http.SendAsync(req);
        if (!res.IsSuccessStatusCode) return null;

        var json = await res.Content.ReadAsStringAsync();
        var list = ParseRecipesArray(json, _auth.CurrentSession?.UserId);
        return list.FirstOrDefault();
    }

    public async Task<Recipe> SaveRecipeAsync(Recipe recipe, bool isUpdate = false)
    {
        if (_auth.CurrentSession is null) throw new InvalidOperationException("User must be signed in.");
        var userId = _auth.CurrentSession.UserId;
        var recipeId = string.IsNullOrWhiteSpace(recipe.Id) ? Guid.NewGuid().ToString() : recipe.Id;

        if (isUpdate)
        {
            using var patchReq = BuildAuthorizedRequest(
                HttpMethod.Patch,
                $"{_config.Url}/rest/v1/recipes?id=eq.{Uri.EscapeDataString(recipeId)}&user_id=eq.{Uri.EscapeDataString(userId)}"
            );
            patchReq.Content = JsonContent.Create(new
            {
                title = recipe.Title.Trim(),
                description = recipe.Description.Trim(),
                image_url = recipe.ImageUrl.Trim(),
                category = recipe.Category,
                difficulty = recipe.Difficulty,
                prep_time = recipe.PrepTime,
                cook_time = recipe.CookTime,
                servings = recipe.Servings,
                calories = recipe.Calories,
                source_url = recipe.SourceUrl,
                updated_at = DateTimeOffset.UtcNow
            });
            var patchRes = await _http.SendAsync(patchReq);
            patchRes.EnsureSuccessStatusCode();

            await DeleteChildrenAsync(recipeId);
        }
        else
        {
            using var insertReq = BuildAuthorizedRequest(HttpMethod.Post, $"{_config.Url}/rest/v1/recipes");
            insertReq.Headers.Add("Prefer", "return=representation");
            insertReq.Content = JsonContent.Create(new
            {
                id = recipeId,
                user_id = userId,
                is_public = false,
                title = recipe.Title.Trim(),
                description = recipe.Description.Trim(),
                image_url = recipe.ImageUrl.Trim(),
                category = recipe.Category,
                difficulty = recipe.Difficulty,
                prep_time = recipe.PrepTime,
                cook_time = recipe.CookTime,
                servings = recipe.Servings,
                calories = recipe.Calories,
                source_url = recipe.SourceUrl
            });
            var insertRes = await _http.SendAsync(insertReq);
            insertRes.EnsureSuccessStatusCode();
        }

        // Insert structured ingredients
        if (recipe.Ingredients.Count > 0)
        {
            var ingPayload = recipe.Ingredients.Select((ing, idx) => new
            {
                recipe_id = recipeId,
                ingredient_name = ing.IngredientName.Trim(),
                quantity = ing.Quantity,
                unit = ing.Unit.Trim(),
                is_optional = ing.IsOptional,
                sort_order = idx
            });
            using var ingReq = BuildAuthorizedRequest(HttpMethod.Post, $"{_config.Url}/rest/v1/recipe_ingredients");
            ingReq.Content = JsonContent.Create(ingPayload);
            var ingRes = await _http.SendAsync(ingReq);
            ingRes.EnsureSuccessStatusCode();
        }

        // Insert ordered steps
        if (recipe.Steps.Count > 0)
        {
            var stepPayload = recipe.Steps.Select((st, idx) => new
            {
                recipe_id = recipeId,
                step_number = idx + 1,
                instruction = st.Instruction.Trim()
            });
            using var stepReq = BuildAuthorizedRequest(HttpMethod.Post, $"{_config.Url}/rest/v1/recipe_steps");
            stepReq.Content = JsonContent.Create(stepPayload);
            var stepRes = await _http.SendAsync(stepReq);
            stepRes.EnsureSuccessStatusCode();
        }

        return (await GetRecipeByIdAsync(recipeId)) ?? recipe;
    }

    public async Task DeleteRecipeAsync(string recipeId)
    {
        if (_auth.CurrentSession is null) throw new InvalidOperationException("User must be signed in.");
        var userId = _auth.CurrentSession.UserId;
        using var req = BuildAuthorizedRequest(
            HttpMethod.Delete,
            $"{_config.Url}/rest/v1/recipes?id=eq.{Uri.EscapeDataString(recipeId)}&user_id=eq.{Uri.EscapeDataString(userId)}"
        );
        var res = await _http.SendAsync(req);
        res.EnsureSuccessStatusCode();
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
            Steps = source.Steps.Select(s => new RecipeStep
            {
                StepNumber = s.StepNumber,
                Instruction = s.Instruction
            }).ToList()
        };

        return await SaveRecipeAsync(copy, isUpdate: false);
    }

    public async Task<string> UploadRecipeImageAsync(IBrowserFile file)
    {
        if (_auth.CurrentSession is null) throw new InvalidOperationException("User must be signed in.");
        if (file.Size > 5 * 1024 * 1024) throw new InvalidOperationException("Image must be 5 MB or smaller.");

        var ext = Path.GetExtension(file.Name).ToLowerInvariant();
        if (ext is not (".jpg" or ".jpeg" or ".png" or ".webp"))
            throw new InvalidOperationException("Only JPEG, PNG, and WebP images are supported.");

        var objectPath = $"{_auth.CurrentSession.UserId}/{Guid.NewGuid()}{ext}";
        var uploadUrl = $"{_config.Url}/storage/v1/object/recipe-images/{objectPath}";

        await using var stream = file.OpenReadStream(5 * 1024 * 1024);
        using var content = new StreamContent(stream);
        content.Headers.ContentType = new MediaTypeHeaderValue(file.ContentType);

        using var req = BuildAuthorizedRequest(HttpMethod.Post, uploadUrl);
        req.Content = content;
        var res = await _http.SendAsync(req);
        res.EnsureSuccessStatusCode();

        return $"{_config.Url}/storage/v1/object/public/recipe-images/{objectPath}";
    }

    public async Task<(ImportedRecipeDraft? Draft, string? Error)> ImportFromUrlAsync(string targetUrl)
    {
        if (!_config.IsConfigured || _auth.CurrentSession is null)
            return (null, "Supabase must be configured and signed in to import recipes.");

        try
        {
            using var req = BuildAuthorizedRequest(HttpMethod.Post, $"{_config.Url}/functions/v1/import-recipe");
            req.Content = JsonContent.Create(new { url = targetUrl.Trim() });
            var res = await _http.SendAsync(req);
            var body = await res.Content.ReadAsStringAsync();
            using var doc = JsonDocument.Parse(body);
            var root = doc.RootElement;

            if (!res.IsSuccessStatusCode)
            {
                var err = root.TryGetProperty("error", out var ep) ? ep.GetString() : "Unable to extract recipe from URL.";
                return (null, err);
            }

            var draft = new ImportedRecipeDraft
            {
                Title = root.TryGetProperty("title", out var t) ? t.GetString() ?? "Imported Recipe" : "Imported Recipe",
                Description = root.TryGetProperty("description", out var d) ? d.GetString() ?? string.Empty : string.Empty,
                ImageUrl = root.TryGetProperty("imageUrl", out var img) ? img.GetString() ?? string.Empty : string.Empty,
                PrepTime = root.TryGetProperty("prepTime", out var pt) ? pt.GetInt32() : 15,
                CookTime = root.TryGetProperty("cookTime", out var ct) ? ct.GetInt32() : 25,
                Servings = root.TryGetProperty("servings", out var sv) ? Math.Max(1, sv.GetInt32()) : 4,
                Calories = root.TryGetProperty("calories", out var cal) && cal.ValueKind == JsonValueKind.Number ? cal.GetInt32() : null,
                SourceUrl = root.TryGetProperty("sourceUrl", out var src) ? src.GetString() ?? targetUrl : targetUrl,
                Category = MapCategory(root.TryGetProperty("category", out var cat) ? cat.GetString() : null),
                Difficulty = "Medium"
            };

            if (root.TryGetProperty("rawIngredients", out var ings) && ings.ValueKind == JsonValueKind.Array)
            {
                foreach (var item in ings.EnumerateArray())
                {
                    var text = item.GetString();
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
                    var text = item.GetString();
                    if (!string.IsNullOrWhiteSpace(text))
                        draft.Steps.Add(new RecipeStep { StepNumber = stepNum++, Instruction = text.Trim() });
                }
            }
            if (draft.Steps.Count == 0) draft.Steps.Add(new RecipeStep());

            return (draft, null);
        }
        catch (Exception ex)
        {
            return (null, $"Import failed: {ex.Message}");
        }
    }

    private async Task DeleteChildrenAsync(string recipeId)
    {
        using var delIng = BuildAuthorizedRequest(HttpMethod.Delete, $"{_config.Url}/rest/v1/recipe_ingredients?recipe_id=eq.{Uri.EscapeDataString(recipeId)}");
        await _http.SendAsync(delIng);

        using var delStep = BuildAuthorizedRequest(HttpMethod.Delete, $"{_config.Url}/rest/v1/recipe_steps?recipe_id=eq.{Uri.EscapeDataString(recipeId)}");
        await _http.SendAsync(delStep);
    }

    private HttpRequestMessage BuildAuthorizedRequest(HttpMethod method, string url)
    {
        var req = new HttpRequestMessage(method, url);
        req.Headers.Add("apikey", _config.AnonKey);
        var token = _auth.CurrentSession?.AccessToken ?? _config.AnonKey;
        req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return req;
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
        using var doc = JsonDocument.Parse(json);
        if (doc.RootElement.ValueKind != JsonValueKind.Array) return results;

        foreach (var el in doc.RootElement.EnumerateArray())
        {
            var userId = el.TryGetProperty("user_id", out var uid) && uid.ValueKind == JsonValueKind.String ? uid.GetString() : null;
            var r = new Recipe
            {
                Id = el.GetProperty("id").GetString() ?? string.Empty,
                UserId = userId,
                IsPublic = el.TryGetProperty("is_public", out var pub) && pub.GetBoolean(),
                Title = el.GetProperty("title").GetString() ?? string.Empty,
                Description = el.TryGetProperty("description", out var desc) ? desc.GetString() ?? string.Empty : string.Empty,
                ImageUrl = el.TryGetProperty("image_url", out var img) ? img.GetString() ?? string.Empty : string.Empty,
                Category = el.GetProperty("category").GetString() ?? "Dinner",
                Difficulty = el.GetProperty("difficulty").GetString() ?? "Easy",
                PrepTime = el.GetProperty("prep_time").GetInt32(),
                CookTime = el.GetProperty("cook_time").GetInt32(),
                Servings = el.GetProperty("servings").GetInt32(),
                Calories = el.TryGetProperty("calories", out var cal) && cal.ValueKind == JsonValueKind.Number ? cal.GetInt32() : null,
                SourceUrl = el.TryGetProperty("source_url", out var src) && src.ValueKind == JsonValueKind.String ? src.GetString() : null,
                CreatedAt = el.TryGetProperty("created_at", out var ca) ? ca.GetDateTimeOffset() : DateTimeOffset.UtcNow,
                UpdatedAt = el.TryGetProperty("updated_at", out var ua) ? ua.GetDateTimeOffset() : DateTimeOffset.UtcNow,
                IsOwner = !string.IsNullOrEmpty(currentUserId) && userId == currentUserId
            };

            if (el.TryGetProperty("recipe_ingredients", out var ings) && ings.ValueKind == JsonValueKind.Array)
            {
                foreach (var ing in ings.EnumerateArray())
                {
                    r.Ingredients.Add(new RecipeIngredient
                    {
                        Id = ing.GetProperty("id").GetString() ?? string.Empty,
                        RecipeId = r.Id,
                        IngredientName = ing.GetProperty("ingredient_name").GetString() ?? string.Empty,
                        Quantity = ing.GetProperty("quantity").GetDecimal(),
                        Unit = ing.GetProperty("unit").GetString() ?? string.Empty,
                        IsOptional = ing.TryGetProperty("is_optional", out var opt) && opt.GetBoolean()
                    });
                }
            }

            if (el.TryGetProperty("recipe_steps", out var steps) && steps.ValueKind == JsonValueKind.Array)
            {
                foreach (var st in steps.EnumerateArray().OrderBy(x => x.GetProperty("step_number").GetInt32()))
                {
                    r.Steps.Add(new RecipeStep
                    {
                        Id = st.GetProperty("id").GetString() ?? string.Empty,
                        RecipeId = r.Id,
                        StepNumber = st.GetProperty("step_number").GetInt32(),
                        Instruction = st.GetProperty("instruction").GetString() ?? string.Empty
                    });
                }
            }

            results.Add(r);
        }

        return results;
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
