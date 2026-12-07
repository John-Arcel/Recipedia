import { useMemo, useState } from 'react';
import { BookOpen, Link2, Plus, Search, Sparkles } from 'lucide-react';
import {
  RECIPE_CATEGORIES,
  RECIPE_DIFFICULTIES,
  type KitchenInventoryItem,
  type Recipe,
  type RecipeCategory,
  type RecipeDifficulty,
} from '../types.ts';
import { analyzeRecipeAgainstInventory } from '../lib/ingredientMatcher.ts';
import { RecipeCard } from './RecipeCard.tsx';

export type SortOption =
  | 'recent'
  | 'alpha'
  | 'prep'
  | 'cook'
  | 'total'
  | 'difficulty'
  | 'calories';

interface RecipeCollectionPageProps {
  mode: 'discover' | 'my-recipes' | 'favorites';
  recipes: Recipe[];
  inventory: KitchenInventoryItem[];
  loading: boolean;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  whatIHaveEnabled: boolean;
  onWhatIHaveChange: (enabled: boolean) => void;
  onSelectRecipe: (recipe: Recipe) => void;
  onToggleFavorite: (recipe: Recipe) => void;
  onAddRecipe?: () => void;
  onImportRecipe?: () => void;
  onGoToInventory?: () => void;
  isGuest?: boolean;
}

const DIFFICULTY_RANK: Record<RecipeDifficulty, number> = {
  Easy: 1,
  Medium: 2,
  Hard: 3,
};

export function RecipeCollectionPage({
  mode,
  recipes,
  inventory,
  loading,
  searchQuery,
  onSearchChange,
  whatIHaveEnabled,
  onWhatIHaveChange,
  onSelectRecipe,
  onToggleFavorite,
  onAddRecipe,
  onImportRecipe,
  onGoToInventory,
  isGuest = false,
}: RecipeCollectionPageProps) {
  const [selectedCategory, setSelectedCategory] = useState<'All' | RecipeCategory>('All');
  const [selectedDifficulty, setSelectedDifficulty] = useState<'All' | RecipeDifficulty>('All');
  const [maxPrepTime, setMaxPrepTime] = useState<string>('all');
  const [maxCookTime, setMaxCookTime] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortOption>('recent');

  const pageMeta =
    mode === 'discover'
      ? {
          eyebrow: 'Recipe Discovery',
          title: 'Discover Dishes Worth Making',
          subtitle:
            'Explore seasonal recipes by category, difficulty, or cooking time—or toggle What I Have to match against your pantry.',
        }
      : mode === 'my-recipes'
      ? {
          eyebrow: 'Personal Cookbook',
          title: 'My Recipes',
          subtitle:
            'Every original creation and imported recipe saved in your private collection.',
        }
      : {
          eyebrow: 'Saved Collection',
          title: 'Favorite Recipes',
          subtitle: 'Dishes you bookmarked for quick access whenever hunger strikes.',
        };

  // Apply search, category, difficulty, prep time, cook time, and sort BEFORE What I Have partition
  const filteredAndSorted = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = recipes.filter((r) => {
      if (selectedCategory !== 'All' && r.category !== selectedCategory) return false;
      if (selectedDifficulty !== 'All' && r.difficulty !== selectedDifficulty) return false;
      if (maxPrepTime !== 'all' && r.prepTime > Number(maxPrepTime)) return false;
      if (maxCookTime !== 'all' && r.cookTime > Number(maxCookTime)) return false;

      if (q) {
        const titleMatch = r.title.toLowerCase().includes(q);
        const categoryMatch = r.category.toLowerCase().includes(q);
        const ingMatch = r.ingredients.some((i) =>
          i.ingredientName.toLowerCase().includes(q)
        );
        if (!titleMatch && !categoryMatch && !ingMatch) return false;
      }

      return true;
    });

    const sorted = [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'alpha':
          return a.title.localeCompare(b.title);
        case 'prep':
          return a.prepTime - b.prepTime;
        case 'cook':
          return a.cookTime - b.cookTime;
        case 'total':
          return a.totalTime - b.totalTime;
        case 'difficulty':
          return DIFFICULTY_RANK[a.difficulty] - DIFFICULTY_RANK[b.difficulty];
        case 'calories': {
          const ca = a.calories ?? Number.MAX_SAFE_INTEGER;
          const cb = b.calories ?? Number.MAX_SAFE_INTEGER;
          return ca - cb;
        }
        case 'recent':
        default:
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
    });

    return sorted;
  }, [
    recipes,
    searchQuery,
    selectedCategory,
    selectedDifficulty,
    maxPrepTime,
    maxCookTime,
    sortBy,
  ]);

  // What I Have strict matching & Almost There analysis
  const { strictRecipes, almostThereAnalyses } = useMemo(() => {
    if (!whatIHaveEnabled) {
      return { strictRecipes: filteredAndSorted, almostThereAnalyses: [] };
    }

    const analyses = filteredAndSorted.map((r) =>
      analyzeRecipeAgainstInventory(r, inventory)
    );

    const strict = analyses
      .filter((a) => a.canMakeStrictly)
      .map((a) => a.recipe);

    const almost = analyses
      .filter(
        (a) =>
          !a.canMakeStrictly &&
          a.missingRequired.length > 0 &&
          a.missingRequired.length <= 2 &&
          a.matchedRequiredCount >= 1
      )
      .sort((a, b) => a.missingRequired.length - b.missingRequired.length);

    return { strictRecipes: strict, almostThereAnalyses: almost };
  }, [filteredAndSorted, whatIHaveEnabled, inventory]);

  return (
    <div className="space-y-7">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#E5DEC9] pb-6">
        <div>
          <p className="text-xs uppercase tracking-widest text-[#4A5D3F] font-medium">
            {pageMeta.eyebrow}
          </p>
          <h1 className="mt-1.5 font-serif text-3xl font-semibold text-[#221F1B]">
            {pageMeta.title}
          </h1>
          <p className="mt-1.5 text-sm text-[#5C554B] max-w-2xl">{pageMeta.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {!isGuest && (
            <button
              type="button"
              role="switch"
              aria-checked={whatIHaveEnabled}
              onClick={() => onWhatIHaveChange(!whatIHaveEnabled)}
              className={`inline-flex items-center gap-2.5 px-4 py-2.5 rounded-lg border text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                whatIHaveEnabled
                  ? 'bg-[#4A5D3F] border-[#4A5D3F] text-white'
                  : 'bg-white border-[#E5DEC9] text-[#221F1B] hover:bg-[#F3EFE7]'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span>What I Have</span>
              <span
                className={`text-xs font-mono px-1.5 py-0.5 rounded ${
                  whatIHaveEnabled
                    ? 'bg-white/20 text-white'
                    : 'bg-[#F3EFE7] text-[#5C554B]'
                }`}
              >
                {whatIHaveEnabled ? 'ON' : 'OFF'}
              </span>
            </button>
          )}

          {mode === 'my-recipes' && onAddRecipe && onImportRecipe && (
            <>
              <button
                type="button"
                onClick={onImportRecipe}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-[#221F1B] bg-white hover:bg-[#F3EFE7] border border-[#E5DEC9] rounded-lg cursor-pointer whitespace-nowrap"
              >
                <Link2 className="w-4 h-4 text-[#4A5D3F]" />
                <span>Import URL</span>
              </button>
              <button
                type="button"
                onClick={onAddRecipe}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-white bg-[#4A5D3F] hover:bg-[#3D4E33] rounded-lg cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>New Recipe</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* What I Have Context Banner */}
      {whatIHaveEnabled && (
        <div className="bg-[#F3EFE7] border border-[#E5DEC9] rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm text-[#221F1B]">
            <span className="font-medium">Strict What I Have filter active:</span>{' '}
            {inventory.length === 0 ? (
              <span className="text-[#5C554B]">
                Your kitchen inventory is empty, so no recipes can be verified as ready yet.
              </span>
            ) : (
              <span className="text-[#5C554B]">
                Showing recipes whose required ingredients match your {inventory.length}{' '}
                stocked items with sufficient quantities. Optional ingredients are ignored.
              </span>
            )}
          </p>
          {onGoToInventory && (
            <button
              type="button"
              onClick={onGoToInventory}
              className="text-sm font-medium text-[#4A5D3F] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Manage Kitchen Inventory
            </button>
          )}
        </div>
      )}

      {/* Search, Category, Difficulty, Time & Sort Toolbar */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedCategory('All')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              selectedCategory === 'All'
                ? 'bg-[#221F1B] text-white'
                : 'bg-white border border-[#E5DEC9] text-[#5C554B] hover:text-[#221F1B]'
            }`}
          >
            All Categories
          </button>
          {RECIPE_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                selectedCategory === cat
                  ? 'bg-[#221F1B] text-white'
                  : 'bg-white border border-[#E5DEC9] text-[#5C554B] hover:text-[#221F1B]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-[#5C554B] absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Filter by title, ingredient, or category..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E5DEC9] rounded-lg focus:outline-none focus:border-[#4A5D3F]"
            />
          </div>

          <select
            aria-label="Filter by difficulty"
            value={selectedDifficulty}
            onChange={(e) =>
              setSelectedDifficulty(e.target.value as 'All' | RecipeDifficulty)
            }
            className="px-3 py-2 text-sm bg-white border border-[#E5DEC9] rounded-lg focus:outline-none focus:border-[#4A5D3F]"
          >
            <option value="All">All Difficulties</option>
            {RECIPE_DIFFICULTIES.map((diff) => (
              <option key={diff} value={diff}>
                {diff}
              </option>
            ))}
          </select>

          <div className="grid grid-cols-2 gap-2">
            <select
              aria-label="Filter by prep time"
              value={maxPrepTime}
              onChange={(e) => setMaxPrepTime(e.target.value)}
              className="px-2.5 py-2 text-sm bg-white border border-[#E5DEC9] rounded-lg focus:outline-none focus:border-[#4A5D3F]"
            >
              <option value="all">Prep: Any</option>
              <option value="10">Prep ≤ 10m</option>
              <option value="20">Prep ≤ 20m</option>
              <option value="30">Prep ≤ 30m</option>
            </select>

            <select
              aria-label="Filter by cook time"
              value={maxCookTime}
              onChange={(e) => setMaxCookTime(e.target.value)}
              className="px-2.5 py-2 text-sm bg-white border border-[#E5DEC9] rounded-lg focus:outline-none focus:border-[#4A5D3F]"
            >
              <option value="all">Cook: Any</option>
              <option value="15">Cook ≤ 15m</option>
              <option value="30">Cook ≤ 30m</option>
              <option value="45">Cook ≤ 45m</option>
            </select>
          </div>

          <select
            aria-label="Sort recipes"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            className="px-3 py-2 text-sm bg-white border border-[#E5DEC9] rounded-lg focus:outline-none focus:border-[#4A5D3F]"
          >
            <option value="recent">Sort: Recently Added</option>
            <option value="alpha">Sort: Alphabetical (A–Z)</option>
            <option value="prep">Sort: Prep Time</option>
            <option value="cook">Sort: Cook Time</option>
            <option value="total">Sort: Total Time</option>
            <option value="difficulty">Sort: Difficulty</option>
            <option value="calories">Sort: Calories</option>
          </select>
        </div>
      </div>

      {/* Main Recipe Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="bg-white border border-[#E5DEC9] rounded-xl overflow-hidden animate-pulse"
            >
              <div className="aspect-[4/3] bg-[#F3EFE7]" />
              <div className="p-5 space-y-2.5">
                <div className="h-3 w-28 bg-[#F3EFE7] rounded" />
                <div className="h-5 w-3/4 bg-[#F3EFE7] rounded" />
                <div className="h-4 w-full bg-[#F3EFE7] rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : strictRecipes.length === 0 ? (
        <div className="bg-white border border-[#E5DEC9] rounded-xl p-12 text-center">
          <BookOpen className="w-8 h-8 text-[#5C554B]/60 mx-auto" />
          <h3 className="mt-3 font-serif text-xl font-semibold text-[#221F1B]">
            {whatIHaveEnabled
              ? 'No recipes match every required ingredient right now'
              : mode === 'my-recipes' && recipes.length === 0
              ? 'No personal recipes yet'
              : mode === 'favorites' && recipes.length === 0
              ? 'No favorite recipes saved yet'
              : 'No recipes match your current filters'}
          </h3>
          <p className="mt-2 text-sm text-[#5C554B] max-w-md mx-auto">
            {whatIHaveEnabled
              ? 'Check Almost There below for dishes missing just 1 or 2 ingredients, or add more items to your Kitchen Inventory.'
              : mode === 'my-recipes' && recipes.length === 0
              ? 'Add a recipe from scratch or import one from your favorite cooking site.'
              : 'Try clearing a filter or searching with another ingredient.'}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            {whatIHaveEnabled && (
              <button
                type="button"
                onClick={() => onWhatIHaveChange(false)}
                className="px-4 py-2 text-sm font-medium text-[#221F1B] bg-[#F3EFE7] hover:bg-[#E5DEC9] rounded-lg cursor-pointer"
              >
                Turn Off What I Have
              </button>
            )}
            {mode === 'my-recipes' && onAddRecipe && (
              <button
                type="button"
                onClick={onAddRecipe}
                className="px-4 py-2 text-sm font-medium text-white bg-[#4A5D3F] hover:bg-[#3D4E33] rounded-lg cursor-pointer"
              >
                Create Recipe
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
          {strictRecipes.map((recipe) => (
            <RecipeCard
              key={recipe.id}
              recipe={recipe}
              onSelect={onSelectRecipe}
              onToggleFavorite={!isGuest ? onToggleFavorite : undefined}
              showFavoriteButton={!isGuest}
            />
          ))}
        </div>
      )}

      {/* Separate Almost There Section when What I Have is ON */}
      {whatIHaveEnabled && almostThereAnalyses.length > 0 && (
        <section className="pt-8 border-t border-[#E5DEC9]">
          <div className="mb-6">
            <p className="text-xs uppercase tracking-widest text-[#B56345] font-medium">
              Almost There
            </p>
            <h2 className="mt-1 font-serif text-2xl font-semibold text-[#221F1B]">
              Missing Just One or Two Ingredients
            </h2>
            <p className="mt-1 text-sm text-[#5C554B]">
              These dishes are kept separate from your strict What I Have matches so you know exactly what to pick up.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
            {almostThereAnalyses.map((analysis) => (
              <RecipeCard
                key={analysis.recipe.id}
                recipe={analysis.recipe}
                missingIngredients={analysis.missingRequired}
                onSelect={onSelectRecipe}
                onToggleFavorite={!isGuest ? onToggleFavorite : undefined}
                showFavoriteButton={!isGuest}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
