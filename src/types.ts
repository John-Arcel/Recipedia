export type RecipeCategory =
  | 'Breakfast'
  | 'Lunch'
  | 'Dinner'
  | 'Snacks'
  | 'Desserts'
  | 'Beverages'
  | 'Appetizers'
  | 'Main Courses'
  | 'Side Dishes';

export type RecipeDifficulty = 'Easy' | 'Medium' | 'Hard';

export type InventoryCategory =
  | 'Vegetables'
  | 'Fruits'
  | 'Meat'
  | 'Seafood'
  | 'Dairy'
  | 'Grains'
  | 'Spices'
  | 'Condiments'
  | 'Baking Ingredients'
  | 'Other';

export const RECIPE_CATEGORIES: RecipeCategory[] = [
  'Breakfast',
  'Lunch',
  'Dinner',
  'Snacks',
  'Desserts',
  'Beverages',
  'Appetizers',
  'Main Courses',
  'Side Dishes',
];

export const RECIPE_DIFFICULTIES: RecipeDifficulty[] = ['Easy', 'Medium', 'Hard'];

export const INVENTORY_CATEGORIES: InventoryCategory[] = [
  'Vegetables',
  'Fruits',
  'Meat',
  'Seafood',
  'Dairy',
  'Grains',
  'Spices',
  'Condiments',
  'Baking Ingredients',
  'Other',
];

export const COMMON_UNITS: string[] = [
  'pieces',
  'cups',
  'tbsp',
  'tsp',
  'ml',
  'l',
  'g',
  'kg',
  'oz',
  'lb',
  'cloves',
  'slices',
  'pinch',
  'bunch',
  'can',
  'to taste',
];

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  createdAt: string;
  updatedAt: string;
}

export interface RecipeIngredient {
  id?: string;
  ingredientName: string;
  quantity: number;
  unit: string;
  isOptional: boolean;
}

export interface RecipeStep {
  id?: string;
  stepNumber: number;
  instruction: string;
}

export interface Recipe {
  id: string;
  userId: string | null;
  isPublic: boolean;
  title: string;
  description: string;
  imageUrl: string;
  category: RecipeCategory;
  difficulty: RecipeDifficulty;
  prepTime: number;
  cookTime: number;
  totalTime: number;
  servings: number;
  calories: number | null;
  sourceUrl: string | null;
  createdAt: string;
  updatedAt: string;
  ingredients: RecipeIngredient[];
  steps: RecipeStep[];
  isFavorite?: boolean;
  isOwner?: boolean;
}

export interface KitchenInventoryItem {
  id: string;
  userId: string;
  ingredientName: string;
  quantity: number;
  unit: string;
  category: InventoryCategory;
  createdAt: string;
  updatedAt: string;
}

export interface RecipeMatchAnalysis {
  recipe: Recipe;
  canMakeStrictly: boolean;
  requiredCount: number;
  matchedRequiredCount: number;
  missingRequired: RecipeIngredient[];
  insufficientQuantity: Array<{
    ingredient: RecipeIngredient;
    availableQuantity: number;
    availableUnit: string;
  }>;
}

export interface DashboardStats {
  totalSavedRecipes: number;
  totalFavoriteRecipes: number;
  totalKitchenIngredients: number;
  totalCustomRecipes: number;
}

export interface ImportedRecipeDraft {
  title: string;
  description: string;
  imageUrl: string;
  category: RecipeCategory;
  difficulty: RecipeDifficulty;
  prepTime: number;
  cookTime: number;
  servings: number;
  calories: number | null;
  sourceUrl: string;
  ingredients: RecipeIngredient[];
  steps: RecipeStep[];
  extractionWarnings?: string[];
}
