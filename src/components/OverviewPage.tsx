import { ArrowRight, BookOpen, Compass, Link2, Package, Plus, Sparkles } from 'lucide-react';
import type { DashboardStats, KitchenInventoryItem, Recipe } from '../types.ts';
import { analyzeRecipeAgainstInventory } from '../lib/ingredientMatcher.ts';
import { RecipeCard } from './RecipeCard.tsx';
import { RecipeImage } from './RecipeImage.tsx';

interface OverviewPageProps {
  userName: string;
  stats: DashboardStats | null;
  recentRecipes: Recipe[];
  discoverRecipes: Recipe[];
  inventory: KitchenInventoryItem[];
  loading: boolean;
  onSelectRecipe: (recipe: Recipe) => void;
  onToggleFavorite: (recipe: Recipe) => void;
  onAddRecipe: () => void;
  onImportRecipe: () => void;
  onGoToInventory: () => void;
  onGoToDiscover: (activateWhatIHave?: boolean) => void;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export function OverviewPage({
  userName,
  stats,
  recentRecipes,
  discoverRecipes,
  inventory,
  loading,
  onSelectRecipe,
  onToggleFavorite,
  onAddRecipe,
  onImportRecipe,
  onGoToInventory,
  onGoToDiscover,
}: OverviewPageProps) {
  const allKnownRecipes = [...recentRecipes, ...discoverRecipes];
  const uniqueMap = new Map<string, Recipe>();
  for (const r of allKnownRecipes) uniqueMap.set(r.id, r);
  const analyses = Array.from(uniqueMap.values()).map((r) =>
    analyzeRecipeAgainstInventory(r, inventory)
  );

  const strictReady = analyses.filter((a) => a.canMakeStrictly);
  const almostThere = analyses.filter(
    (a) => !a.canMakeStrictly && a.missingRequired.length > 0 && a.missingRequired.length <= 2
  );

  const featuredRecipe = discoverRecipes[0] || recentRecipes[0] || null;

  return (
    <div className="space-y-10">
      {/* Welcome Header */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-[#E5DEC9] pb-8">
        <div>
          <p className="text-xs uppercase tracking-widest text-[#4A5D3F] font-medium">
            Personal Cookbook Overview
          </p>
          <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-semibold text-[#221F1B]">
            {getGreeting()}, {userName.split(' ')[0]}!
          </h1>
          <p className="mt-2 text-sm sm:text-base text-[#5C554B] max-w-2xl">
            Your kitchen table is set. Browse your saved recipes, organize what is in your pantry, or see what you can prepare tonight.
          </p>
        </div>

        {/* Quick Actions */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onAddRecipe}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#4A5D3F] hover:bg-[#3D4E33] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Add Recipe</span>
          </button>
          <button
            type="button"
            onClick={onImportRecipe}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-[#221F1B] bg-white hover:bg-[#F3EFE7] border border-[#E5DEC9] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Link2 className="w-4 h-4 text-[#4A5D3F]" />
            <span>Import Recipe</span>
          </button>
          <button
            type="button"
            onClick={onGoToInventory}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-[#221F1B] bg-white hover:bg-[#F3EFE7] border border-[#E5DEC9] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Package className="w-4 h-4 text-[#4A5D3F]" />
            <span>Manage Inventory</span>
          </button>
          <button
            type="button"
            onClick={() => onGoToDiscover(false)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-[#221F1B] bg-white hover:bg-[#F3EFE7] border border-[#E5DEC9] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Compass className="w-4 h-4 text-[#4A5D3F]" />
            <span>Explore Recipes</span>
          </button>
        </div>
      </section>

      {/* Statistics Strip (Real DB records) */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {loading || !stats ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="bg-white border border-[#E5DEC9] rounded-xl p-5 animate-pulse"
            >
              <div className="h-3 w-24 bg-[#F3EFE7] rounded" />
              <div className="mt-4 h-8 w-14 bg-[#F3EFE7] rounded" />
            </div>
          ))
        ) : (
          <>
            <div className="bg-white border border-[#E5DEC9] rounded-xl p-5">
              <p className="text-xs text-[#5C554B] font-medium">Total Saved Recipes</p>
              <p className="mt-2 font-serif text-3xl font-semibold text-[#221F1B] tabular-nums">
                {stats.totalSavedRecipes}
              </p>
            </div>
            <div className="bg-white border border-[#E5DEC9] rounded-xl p-5">
              <p className="text-xs text-[#5C554B] font-medium">Favorite Recipes</p>
              <p className="mt-2 font-serif text-3xl font-semibold text-[#221F1B] tabular-nums">
                {stats.totalFavoriteRecipes}
              </p>
            </div>
            <div className="bg-white border border-[#E5DEC9] rounded-xl p-5">
              <p className="text-xs text-[#5C554B] font-medium">Kitchen Ingredients</p>
              <p className="mt-2 font-serif text-3xl font-semibold text-[#221F1B] tabular-nums">
                {stats.totalKitchenIngredients}
              </p>
            </div>
            <div className="bg-white border border-[#E5DEC9] rounded-xl p-5">
              <p className="text-xs text-[#5C554B] font-medium">Custom Recipes</p>
              <p className="mt-2 font-serif text-3xl font-semibold text-[#221F1B] tabular-nums">
                {stats.totalCustomRecipes}
              </p>
            </div>
          </>
        )}
      </section>

      {/* What Can I Cook? + Featured Recipe Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* What Can I Cook? */}
        <div className="lg:col-span-5 bg-[#F3EFE7] border border-[#E5DEC9] rounded-xl p-7 flex flex-col justify-between">
          <div>
            <div className="w-10 h-10 rounded-lg bg-white border border-[#E5DEC9] flex items-center justify-center text-[#4A5D3F]">
              <Sparkles className="w-5 h-5" />
            </div>
            <h2 className="mt-5 font-serif text-2xl font-semibold text-[#221F1B]">
              What Can I Cook?
            </h2>
            <p className="mt-2 text-sm text-[#5C554B] leading-relaxed">
              {inventory.length === 0
                ? 'Add ingredients currently in your fridge and pantry to automatically uncover recipes you can prepare right now.'
                : `You currently have ${inventory.length} ${
                    inventory.length === 1 ? 'ingredient' : 'ingredients'
                  } stocked in your kitchen.`}
            </p>

            {inventory.length > 0 && (
              <div className="mt-6 pt-5 border-t border-[#E5DEC9] grid grid-cols-2 gap-4">
                <div>
                  <p className="font-serif text-2xl font-semibold text-[#4A5D3F] tabular-nums">
                    {strictReady.length}
                  </p>
                  <p className="text-xs text-[#5C554B] mt-0.5">Ready to cook now</p>
                </div>
                <div>
                  <p className="font-serif text-2xl font-semibold text-[#B56345] tabular-nums">
                    {almostThere.length}
                  </p>
                  <p className="text-xs text-[#5C554B] mt-0.5">Almost there (1–2 missing)</p>
                </div>
              </div>
            )}
          </div>

          <div className="mt-7 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onGoToDiscover(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#4A5D3F] hover:bg-[#3D4E33] rounded-lg transition-colors cursor-pointer"
            >
              <span>Open What I Have</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onGoToInventory}
              className="px-4 py-2.5 text-sm font-medium text-[#221F1B] bg-white hover:bg-[#FAF8F4] border border-[#E5DEC9] rounded-lg transition-colors cursor-pointer"
            >
              Update Pantry
            </button>
          </div>
        </div>

        {/* Featured Recipe */}
        {featuredRecipe && (
          <div
            onClick={() => onSelectRecipe(featuredRecipe)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectRecipe(featuredRecipe);
              }
            }}
            className="lg:col-span-7 group bg-white border border-[#E5DEC9] rounded-xl overflow-hidden grid grid-cols-1 sm:grid-cols-12 cursor-pointer hover:border-[#4A5D3F]/50 transition-colors"
          >
            <div className="sm:col-span-6 aspect-[4/3] sm:aspect-auto sm:h-full bg-[#F3EFE7] overflow-hidden">
              <RecipeImage
                src={featuredRecipe.imageUrl}
                alt={featuredRecipe.title}
                category={featuredRecipe.category}
                className="w-full h-full transition-transform duration-300 group-hover:scale-[1.03]"
              />
            </div>
            <div className="sm:col-span-6 p-7 flex flex-col justify-between">
              <div>
                <p className="text-xs uppercase tracking-widest text-[#4A5D3F] font-medium">
                  Featured Recipe
                </p>
                <h3 className="mt-2 font-serif text-2xl font-semibold text-[#221F1B] group-hover:text-[#4A5D3F] transition-colors">
                  {featuredRecipe.title}
                </h3>
                <div className="mt-2 flex items-center gap-2 text-xs text-[#5C554B] tabular-nums">
                  <span>{featuredRecipe.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{featuredRecipe.totalTime} min</span>
                  <span aria-hidden="true">·</span>
                  <span>{featuredRecipe.servings} servings</span>
                </div>
                <p className="mt-3 text-sm text-[#5C554B] leading-relaxed line-clamp-3">
                  {featuredRecipe.description}
                </p>
              </div>
              <div className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-[#4A5D3F]">
                <span>Read full recipe</span>
                <ArrowRight className="w-4 h-4" />
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Recently Added Recipes */}
      <section>
        <div className="flex items-end justify-between gap-4 mb-6">
          <div>
            <h2 className="font-serif text-2xl font-semibold text-[#221F1B]">
              Recently Added to Your Cookbook
            </h2>
            <p className="mt-1 text-sm text-[#5C554B]">
              Your latest custom creations and imported recipes.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="bg-white border border-[#E5DEC9] rounded-xl overflow-hidden animate-pulse"
              >
                <div className="aspect-[4/3] bg-[#F3EFE7]" />
                <div className="p-5 space-y-2">
                  <div className="h-3 w-28 bg-[#F3EFE7] rounded" />
                  <div className="h-5 w-full bg-[#F3EFE7] rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : recentRecipes.length === 0 ? (
          <div className="bg-white border border-[#E5DEC9] rounded-xl p-10 text-center">
            <BookOpen className="w-8 h-8 text-[#5C554B]/60 mx-auto" />
            <h3 className="mt-3 font-serif text-xl font-semibold text-[#221F1B]">
              Your personal cookbook is ready for its first recipe
            </h3>
            <p className="mt-1.5 text-sm text-[#5C554B] max-w-md mx-auto">
              Create an original recipe from scratch, paste a link from your favorite food blog, or save a dish from Discover.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={onAddRecipe}
                className="px-4 py-2 text-sm font-medium text-white bg-[#4A5D3F] hover:bg-[#3D4E33] rounded-lg cursor-pointer"
              >
                Create First Recipe
              </button>
              <button
                type="button"
                onClick={onImportRecipe}
                className="px-4 py-2 text-sm font-medium text-[#221F1B] bg-[#F3EFE7] hover:bg-[#E5DEC9] rounded-lg cursor-pointer"
              >
                Import from URL
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {recentRecipes.map((recipe) => (
              <RecipeCard
                key={recipe.id}
                recipe={recipe}
                onSelect={onSelectRecipe}
                onToggleFavorite={onToggleFavorite}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
