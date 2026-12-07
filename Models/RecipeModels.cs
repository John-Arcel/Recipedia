namespace Recipedia.Models;

public static class RecipeTaxonomy
{
    public static readonly string[] Categories =
    [
        "Breakfast", "Lunch", "Dinner", "Snacks", "Desserts",
        "Beverages", "Appetizers", "Main Courses", "Side Dishes"
    ];

    public static readonly string[] Difficulties = ["Easy", "Medium", "Hard"];

    public static readonly string[] CommonUnits =
    [
        "pieces", "cups", "tbsp", "tsp", "ml", "l", "g", "kg",
        "oz", "lb", "cloves", "slices", "pinch", "bunch", "can", "to taste"
    ];
}

public class RecipeIngredient
{
    public string Id { get; set; } = Guid.NewGuid().ToString();
    public string RecipeId { get; set; } = string.Empty;
    public string IngredientName { get; set; } = string.Empty;
    public decimal Quantity { get; set; } = 1;
    public string Unit { get; set; } = "pieces";
    public bool IsOptional { get; set; }
}

public class RecipeStep
{
    public string Id { get; set; } = Guid.NewGuid().ToString();
    public string RecipeId { get; set; } = string.Empty;
    public int StepNumber { get; set; } = 1;
    public string Instruction { get; set; } = string.Empty;
}

public class Recipe
{
    public string Id { get; set; } = string.Empty;
    public string? UserId { get; set; }
    public bool IsPublic { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string ImageUrl { get; set; } = string.Empty;
    public string Category { get; set; } = "Dinner";
    public string Difficulty { get; set; } = "Easy";
    public int PrepTime { get; set; }
    public int CookTime { get; set; }
    public int TotalTime => PrepTime + CookTime;
    public int Servings { get; set; } = 4;
    public int? Calories { get; set; }
    public string? SourceUrl { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;

    public List<RecipeIngredient> Ingredients { get; set; } = [];
    public List<RecipeStep> Steps { get; set; } = [];
    public bool IsFavorite { get; set; }
    public bool IsOwner { get; set; }
}

public class ImportedRecipeDraft
{
    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string ImageUrl { get; set; } = string.Empty;
    public string Category { get; set; } = "Dinner";
    public string Difficulty { get; set; } = "Easy";
    public int PrepTime { get; set; }
    public int CookTime { get; set; }
    public int Servings { get; set; } = 4;
    public int? Calories { get; set; }
    public string SourceUrl { get; set; } = string.Empty;
    public List<RecipeIngredient> Ingredients { get; set; } = [];
    public List<RecipeStep> Steps { get; set; } = [];
    public List<string> ExtractionWarnings { get; set; } = [];
}
