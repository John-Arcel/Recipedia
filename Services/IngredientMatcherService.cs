using System.Text.RegularExpressions;
using Recipedia.Models;

namespace Recipedia.Services;

public class IngredientMatcherService
{
    private static readonly Dictionary<string, string> IrregularSingulars = new(StringComparer.OrdinalIgnoreCase)
    {
        ["tomatoes"] = "tomato",
        ["potatoes"] = "potato",
        ["leaves"] = "leaf",
        ["loaves"] = "loaf",
        ["halves"] = "half",
        ["cloves"] = "clove",
        ["berries"] = "berry",
        ["blackberries"] = "blackberry",
        ["blueberries"] = "blueberry",
        ["strawberries"] = "strawberry",
        ["raspberries"] = "raspberry",
        ["cherries"] = "cherry",
        ["scallions"] = "scallion",
        ["shallots"] = "shallot",
        ["eggs"] = "egg",
        ["onions"] = "onion",
        ["carrots"] = "carrot",
        ["lemons"] = "lemon",
        ["limes"] = "lime",
        ["oranges"] = "orange",
        ["avocados"] = "avocado",
        ["peppers"] = "pepper",
        ["thighs"] = "thigh",
        ["fillets"] = "fillet"
    };

    private static readonly Dictionary<string, string> UnitAliases = new(StringComparer.OrdinalIgnoreCase)
    {
        ["c"] = "cup", ["cup"] = "cup", ["cups"] = "cup",
        ["tbsp"] = "tbsp", ["tablespoon"] = "tbsp", ["tablespoons"] = "tbsp", ["tbs"] = "tbsp",
        ["tsp"] = "tsp", ["teaspoon"] = "tsp", ["teaspoons"] = "tsp",
        ["ml"] = "ml", ["milliliter"] = "ml", ["milliliters"] = "ml",
        ["l"] = "l", ["liter"] = "l", ["liters"] = "l",
        ["g"] = "g", ["gram"] = "g", ["grams"] = "g",
        ["kg"] = "kg", ["kilogram"] = "kg", ["kilograms"] = "kg",
        ["oz"] = "oz", ["ounce"] = "oz", ["ounces"] = "oz",
        ["lb"] = "lb", ["lbs"] = "lb", ["pound"] = "lb", ["pounds"] = "lb",
        ["pc"] = "piece", ["pcs"] = "piece", ["piece"] = "piece", ["pieces"] = "piece", ["whole"] = "piece",
        ["clove"] = "clove", ["cloves"] = "clove",
        ["slice"] = "slice", ["slices"] = "slice",
        ["pinch"] = "pinch", ["pinches"] = "pinch",
        ["bunch"] = "bunch", ["bunches"] = "bunch",
        ["can"] = "can", ["cans"] = "can",
        ["to taste"] = "to taste"
    };

    private static readonly Dictionary<string, decimal> VolumeToMl = new(StringComparer.OrdinalIgnoreCase)
    {
        ["tsp"] = 4.92892m,
        ["tbsp"] = 14.7868m,
        ["cup"] = 236.588m,
        ["ml"] = 1m,
        ["l"] = 1000m
    };

    private static readonly Dictionary<string, decimal> WeightToG = new(StringComparer.OrdinalIgnoreCase)
    {
        ["g"] = 1m,
        ["kg"] = 1000m,
        ["oz"] = 28.3495m,
        ["lb"] = 453.592m
    };

    public string NormalizeIngredientName(string raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return string.Empty;
        var cleaned = Regex.Replace(raw.ToLowerInvariant().Trim(), @"[,.;:()]", " ");
        cleaned = Regex.Replace(cleaned, @"\s+", " ").Trim();
        if (string.IsNullOrEmpty(cleaned)) return string.Empty;

        var words = cleaned.Split(' ');
        for (int i = 0; i < words.Length; i++)
        {
            var w = words[i];
            if (IrregularSingulars.TryGetValue(w, out var irregular))
            {
                words[i] = irregular;
            }
            else if (w.Length > 4 && w.EndsWith("ies", StringComparison.Ordinal))
            {
                words[i] = w[..^3] + "y";
            }
            else if (w.Length > 4 && w.EndsWith("es", StringComparison.Ordinal) &&
                     Regex.IsMatch(w, @"(ches|shes|sses|xes|zes)$"))
            {
                words[i] = w[..^2];
            }
            else if (w.Length > 3 && w.EndsWith('s') && !w.EndsWith("ss", StringComparison.Ordinal) && !w.EndsWith("us", StringComparison.Ordinal))
            {
                words[i] = w[..^1];
            }
        }

        return string.Join(' ', words);
    }

    public string NormalizeUnit(string raw)
    {
        var cleaned = (raw ?? string.Empty).ToLowerInvariant().Trim().Replace(".", "");
        return UnitAliases.TryGetValue(cleaned, out var mapped) ? mapped : cleaned;
    }

    public bool HasSufficientQuantity(decimal requiredQty, string requiredUnitRaw, decimal availableQty, string availableUnitRaw)
    {
        if (availableQty <= 0) return false;
        if (requiredQty <= 0) return true;

        var reqUnit = NormalizeUnit(requiredUnitRaw);
        var availUnit = NormalizeUnit(availableUnitRaw);

        if (reqUnit is "to taste" or "pinch") return availableQty > 0;
        if (reqUnit == availUnit) return availableQty + 0.0001m >= requiredQty;

        if (VolumeToMl.TryGetValue(reqUnit, out var reqVol) && VolumeToMl.TryGetValue(availUnit, out var availVol))
        {
            return (availableQty * availVol) + 0.01m >= (requiredQty * reqVol);
        }

        if (WeightToG.TryGetValue(reqUnit, out var reqWt) && WeightToG.TryGetValue(availUnit, out var availWt))
        {
            return (availableQty * availWt) + 0.01m >= (requiredQty * reqWt);
        }

        if ((reqUnit is "" or "piece") && (availUnit is "" or "piece"))
        {
            return availableQty + 0.0001m >= requiredQty;
        }

        return false;
    }

    public RecipeMatchAnalysis AnalyzeRecipe(Recipe recipe, IEnumerable<KitchenInventoryItem> inventory)
    {
        var required = recipe.Ingredients.Where(i => !i.IsOptional).ToList();
        var lookup = new Dictionary<string, List<KitchenInventoryItem>>(StringComparer.OrdinalIgnoreCase);

        foreach (var item in inventory)
        {
            var key = NormalizeIngredientName(item.IngredientName);
            if (string.IsNullOrEmpty(key)) continue;
            if (!lookup.TryGetValue(key, out var list))
            {
                list = [];
                lookup[key] = list;
            }
            list.Add(item);
        }

        var missing = new List<RecipeIngredient>();
        int matched = 0;

        foreach (var reqIng in required)
        {
            var key = NormalizeIngredientName(reqIng.IngredientName);
            if (!lookup.TryGetValue(key, out var candidates) || candidates.Count == 0)
            {
                missing.Add(reqIng);
                continue;
            }

            bool satisfied = candidates.Any(c => HasSufficientQuantity(reqIng.Quantity, reqIng.Unit, c.Quantity, c.Unit));
            if (satisfied) matched++;
            else missing.Add(reqIng);
        }

        return new RecipeMatchAnalysis
        {
            Recipe = recipe,
            CanMakeStrictly = required.Count > 0 && missing.Count == 0,
            RequiredCount = required.Count,
            MatchedRequiredCount = matched,
            MissingRequired = missing
        };
    }

    public string FormatScaledQuantity(decimal quantity, decimal scale)
    {
        var scaled = quantity * scale;
        if (scaled <= 0) return "0";
        var rounded = Math.Round(scaled, 2);
        return rounded % 1 == 0 ? ((int)rounded).ToString() : rounded.ToString("0.##");
    }
}
