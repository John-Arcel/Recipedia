import { useState } from 'react';
import {
  ArrowLeft,
  BookmarkPlus,
  Check,
  ChefHat,
  Edit2,
  ExternalLink,
  Heart,
  Minus,
  Plus,
  Trash2,
} from 'lucide-react';
import type { KitchenInventoryItem, Recipe } from '../types.ts';
import {
  analyzeRecipeAgainstInventory,
  formatScaledQuantity,
} from '../lib/ingredientMatcher.ts';
import { RecipeImage } from './RecipeImage.tsx';
import { ConfirmDialog } from './Toast.tsx';

interface RecipeDetailPageProps {
  recipe: Recipe;
  inventory: KitchenInventoryItem[];
  isAuthenticated: boolean;
  onBack: () => void;
  onStartCooking: (scaledServings: number) => void;
  onToggleFavorite: (recipe: Recipe) => void;
  onEdit: (recipe: Recipe) => void;
  onDelete: (recipe: Recipe) => Promise<void>;
  onSaveToCookbook: (recipe: Recipe) => Promise<void>;
}

export function RecipeDetailPage({
  recipe,
  inventory,
  isAuthenticated,
  onBack,
  onStartCooking,
  onToggleFavorite,
  onEdit,
  onDelete,
  onSaveToCookbook,
}: RecipeDetailPageProps) {
  const [servings, setServings] = useState(recipe.servings);
  const [checkedIngredients, setCheckedIngredients] = useState<Set<number>>(new Set());
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const scaleFactor = servings / Math.max(1, recipe.servings);

  const matchAnalysis = isAuthenticated
    ? analyzeRecipeAgainstInventory(recipe, inventory)
    : null;
  const missingNames = new Set(
    matchAnalysis?.missingRequired.map((m) => m.ingredientName.toLowerCase()) ?? []
  );

  const toggleIngredient = (index: number) => {
    setCheckedIngredients((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  return (
    <div className="max-w-5xl mx-auto space-y-10 pb-12">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm text-[#5C554B] hover:text-[#221F1B] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>

        <div className="flex flex-wrap items-center gap-2.5">
          {isAuthenticated && (
            <button
              type="button"
              onClick={() => onToggleFavorite(recipe)}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-white hover:bg-[#F3EFE7] border border-[#E5DEC9] rounded-lg cursor-pointer"
            >
              <Heart
                className={`w-4 h-4 ${
                  recipe.isFavorite
                    ? 'fill-[#B56345] text-[#B56345]'
                    : 'text-[#5C554B]'
                }`}
              />
              <span>{recipe.isFavorite ? 'Favorited' : 'Favorite'}</span>
            </button>
          )}

          {isAuthenticated && !recipe.isOwner && (
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await onSaveToCookbook(recipe);
                } finally {
                  setBusy(false);
                }
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-[#F3EFE7] hover:bg-[#E5DEC9] border border-[#E5DEC9] text-[#221F1B] rounded-lg cursor-pointer"
            >
              <BookmarkPlus className="w-4 h-4 text-[#4A5D3F]" />
              <span>Save to My Recipes</span>
            </button>
          )}

          {recipe.isOwner && (
            <>
              <button
                type="button"
                onClick={() => onEdit(recipe)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-white hover:bg-[#F3EFE7] border border-[#E5DEC9] rounded-lg cursor-pointer"
              >
                <Edit2 className="w-4 h-4 text-[#5C554B]" />
                <span>Edit</span>
              </button>
              <button
                type="button"
                onClick={() => setDeleteConfirmOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-[#B56345] bg-white hover:bg-[#B56345]/10 border border-[#E5DEC9] rounded-lg cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => onStartCooking(servings)}
            className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-[#4A5D3F] hover:bg-[#3D4E33] rounded-lg cursor-pointer"
          >
            <ChefHat className="w-4 h-4" />
            <span>Start Cooking</span>
          </button>
        </div>
      </div>

      {/* Magazine Recipe Header */}
      <header className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 aspect-[4/3] rounded-2xl overflow-hidden border border-[#E5DEC9] bg-[#F3EFE7]">
          <RecipeImage
            src={recipe.imageUrl}
            alt={recipe.title}
            category={recipe.category}
            className="w-full h-full"
          />
        </div>

        <div className="lg:col-span-5 flex flex-col justify-between py-1">
          <div>
            <div className="flex items-center gap-2 text-xs text-[#4A5D3F] font-medium uppercase tracking-wider">
              <span>{recipe.category}</span>
              <span aria-hidden="true">·</span>
              <span>{recipe.difficulty}</span>
            </div>
            <h1 className="mt-3 font-serif text-3xl sm:text-4xl font-semibold text-[#221F1B] leading-tight">
              {recipe.title}
            </h1>
            {recipe.description && (
              <p className="mt-4 text-base text-[#5C554B] leading-relaxed">
                {recipe.description}
              </p>
            )}
            {recipe.sourceUrl && (
              <a
                href={recipe.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-flex items-center gap-1.5 text-xs text-[#4A5D3F] hover:underline"
              >
                <span>Original recipe source</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>

          <div className="mt-8 pt-6 border-t border-[#E5DEC9] grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-4 tabular-nums">
            <div>
              <p className="text-xs text-[#5C554B]">Prep Time</p>
              <p className="mt-0.5 font-mono text-base font-medium text-[#221F1B]">
                {recipe.prepTime} min
              </p>
            </div>
            <div>
              <p className="text-xs text-[#5C554B]">Cook Time</p>
              <p className="mt-0.5 font-mono text-base font-medium text-[#221F1B]">
                {recipe.cookTime} min
              </p>
            </div>
            <div>
              <p className="text-xs text-[#5C554B]">Total Time</p>
              <p className="mt-0.5 font-mono text-base font-medium text-[#221F1B]">
                {recipe.totalTime} min
              </p>
            </div>
            <div>
              <p className="text-xs text-[#5C554B]">
                {recipe.calories !== null ? 'Calories' : 'Original Yield'}
              </p>
              <p className="mt-0.5 font-mono text-base font-medium text-[#221F1B]">
                {recipe.calories !== null
                  ? `${recipe.calories} kcal`
                  : `${recipe.servings} servings`}
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* Ingredients & Instructions Two-Column Editorial Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 pt-6 border-t border-[#E5DEC9]">
        {/* Ingredients Column */}
        <section className="lg:col-span-5 space-y-5">
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-serif text-2xl font-semibold text-[#221F1B]">
              Ingredients
            </h2>

            {/* Serving Adjustment Controls */}
            <div className="flex items-center gap-2 bg-[#F3EFE7] border border-[#E5DEC9] rounded-lg px-2 py-1">
              <button
                type="button"
                onClick={() => setServings((s) => Math.max(1, s - 1))}
                aria-label="Decrease servings"
                className="w-7 h-7 rounded flex items-center justify-center text-[#221F1B] hover:bg-[#E5DEC9] cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="text-xs font-mono tabular-nums px-1 text-[#221F1B] whitespace-nowrap">
                {servings} {servings === 1 ? 'serving' : 'servings'}
              </span>
              <button
                type="button"
                onClick={() => setServings((s) => Math.min(50, s + 1))}
                aria-label="Increase servings"
                className="w-7 h-7 rounded flex items-center justify-center text-[#221F1B] hover:bg-[#E5DEC9] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {servings !== recipe.servings && (
            <p className="text-xs text-[#4A5D3F]">
              Scaled from {recipe.servings} servings (saved recipe remains unchanged).{' '}
              <button
                type="button"
                onClick={() => setServings(recipe.servings)}
                className="underline cursor-pointer"
              >
                Reset
              </button>
            </p>
          )}

          <ul className="bg-white border border-[#E5DEC9] rounded-xl divide-y divide-[#E5DEC9]">
            {recipe.ingredients.map((ing, idx) => {
              const checked = checkedIngredients.has(idx);
              const isMissingInPantry =
                isAuthenticated &&
                inventory.length > 0 &&
                !ing.isOptional &&
                missingNames.has(ing.ingredientName.toLowerCase());

              return (
                <li key={idx}>
                  <button
                    type="button"
                    onClick={() => toggleIngredient(idx)}
                    className="w-full px-4 py-3.5 flex items-start gap-3 text-left hover:bg-[#FAF8F4] transition-colors cursor-pointer"
                  >
                    <span
                      className={`mt-0.5 w-5 h-5 rounded border flex items-center justify-center shrink-0 transition-colors ${
                        checked
                          ? 'bg-[#4A5D3F] border-[#4A5D3F] text-white'
                          : 'border-[#C9BFA9] bg-white'
                      }`}
                    >
                      {checked && <Check className="w-3.5 h-3.5" />}
                    </span>
                    <div className="flex-1 text-sm leading-snug">
                      <span
                        className={
                          checked ? 'line-through text-[#5C554B]' : 'text-[#221F1B]'
                        }
                      >
                        <span className="font-mono tabular-nums font-medium">
                          {formatScaledQuantity(ing.quantity, scaleFactor)}{' '}
                          {ing.unit}
                        </span>{' '}
                        {ing.ingredientName}
                      </span>
                      {ing.isOptional && (
                        <span className="ml-2 text-xs text-[#5C554B]">(optional)</span>
                      )}
                      {isMissingInPantry && (
                        <span className="block text-xs text-[#B56345] mt-0.5">
                          Not in kitchen inventory
                        </span>
                      )}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Instructions Column */}
        <section className="lg:col-span-7 space-y-5">
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-serif text-2xl font-semibold text-[#221F1B]">
              Preparation Steps
            </h2>
            <button
              type="button"
              onClick={() => onStartCooking(servings)}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#4A5D3F] hover:bg-[#3D4E33] rounded-lg cursor-pointer"
            >
              <ChefHat className="w-4 h-4" />
              <span>Start Cooking</span>
            </button>
          </div>

          <ol className="space-y-4">
            {recipe.steps.map((step) => (
              <li
                key={step.stepNumber}
                className="bg-white border border-[#E5DEC9] rounded-xl p-5 flex gap-4"
              >
                <span className="font-mono text-sm font-medium text-[#4A5D3F] tabular-nums shrink-0 pt-0.5">
                  {String(step.stepNumber).padStart(2, '0')}.
                </span>
                <p className="text-base text-[#221F1B] leading-relaxed">
                  {step.instruction}
                </p>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <ConfirmDialog
        open={deleteConfirmOpen}
        title="Delete recipe?"
        message={`Are you sure you want to permanently delete "${recipe.title}"? This action cannot be undone.`}
        confirmLabel="Delete Recipe"
        busy={busy}
        onCancel={() => setDeleteConfirmOpen(false)}
        onConfirm={async () => {
          setBusy(true);
          try {
            await onDelete(recipe);
          } finally {
            setBusy(false);
          }
        }}
      />
    </div>
  );
}
