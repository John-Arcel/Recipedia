namespace Recipedia.Models;

public static class InventoryTaxonomy
{
    public static readonly string[] Categories =
    [
        "Vegetables", "Fruits", "Meat", "Seafood", "Dairy",
        "Grains", "Spices", "Condiments", "Baking Ingredients", "Other"
    ];
}

public class KitchenInventoryItem
{
    public string Id { get; set; } = string.Empty;
    public string UserId { get; set; } = string.Empty;
    public string IngredientName { get; set; } = string.Empty;
    public decimal Quantity { get; set; } = 1;
    public string Unit { get; set; } = "pieces";
    public string Category { get; set; } = "Vegetables";
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;
}

public class RecipeMatchAnalysis
{
    public Recipe Recipe { get; set; } = new();
    public bool CanMakeStrictly { get; set; }
    public int RequiredCount { get; set; }
    public int MatchedRequiredCount { get; set; }
    public List<RecipeIngredient> MissingRequired { get; set; } = [];
}

public class DashboardStats
{
    public int TotalSavedRecipes { get; set; }
    public int TotalFavoriteRecipes { get; set; }
    public int TotalKitchenIngredients { get; set; }
    public int TotalCustomRecipes { get; set; }
}
