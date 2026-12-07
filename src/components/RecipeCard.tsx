import { Heart } from 'lucide-react';
import type { Recipe, RecipeIngredient } from '../types.ts';
import { RecipeImage } from './RecipeImage.tsx';

interface RecipeCardProps {
  recipe: Recipe;
  onSelect: (recipe: Recipe) => void;
  onToggleFavorite?: (recipe: Recipe) => void;
  missingIngredients?: RecipeIngredient[];
  showFavoriteButton?: boolean;
}

export function RecipeCard({
  recipe,
  onSelect,
  onToggleFavorite,
  missingIngredients,
  showFavoriteButton = true,
}: RecipeCardProps) {
  return (
    <article
      onClick={() => onSelect(recipe)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(recipe);
        }
      }}
      tabIndex={0}
      role="button"
      className="group flex flex-col bg-white border border-[#E5DEC9] rounded-xl overflow-hidden cursor-pointer transition-transform duration-200 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-[#4A5D3F]"
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#F3EFE7]">
        <RecipeImage
          src={recipe.imageUrl}
          alt={recipe.title}
          category={recipe.category}
          className="w-full h-full transition-transform duration-300 group-hover:scale-[1.03]"
        />
        {showFavoriteButton && onToggleFavorite && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(recipe);
            }}
            aria-label={
              recipe.isFavorite
                ? `Remove ${recipe.title} from favorites`
                : `Save ${recipe.title} to favorites`
            }
            className="absolute top-3 right-3 w-10 h-10 rounded-full bg-[#FAF8F4]/92 border border-[#E5DEC9] flex items-center justify-center text-[#221F1B] hover:bg-white transition-colors cursor-pointer"
          >
            <Heart
              className={`w-4 h-4 transition-colors ${
                recipe.isFavorite
                  ? 'fill-[#B56345] text-[#B56345]'
                  : 'text-[#5C554B] group-hover:text-[#221F1B]'
              }`}
            />
          </button>
        )}
      </div>

      <div className="flex flex-col flex-1 p-5">
        <div className="flex items-center gap-2 text-xs text-[#5C554B] tabular-nums">
          <span>{recipe.category}</span>
          <span aria-hidden="true">·</span>
          <span>{recipe.totalTime} min</span>
          <span aria-hidden="true">·</span>
          <span>{recipe.difficulty}</span>
        </div>

        <h3 className="mt-2 font-serif text-lg font-semibold text-[#221F1B] leading-snug line-clamp-2 group-hover:text-[#4A5D3F] transition-colors">
          {recipe.title}
        </h3>

        {recipe.description && (
          <p className="mt-2 text-sm text-[#5C554B] leading-relaxed line-clamp-2">
            {recipe.description}
          </p>
        )}

        {missingIngredients && missingIngredients.length > 0 && (
          <div className="mt-auto pt-3 border-t border-[#E5DEC9]/70 text-xs text-[#B56345]">
            <span className="font-medium">
              Missing {missingIngredients.length}{' '}
              {missingIngredients.length === 1 ? 'ingredient' : 'ingredients'}:
            </span>{' '}
            <span className="text-[#5C554B]">
              {missingIngredients.map((m) => m.ingredientName).join(', ')}
            </span>
          </div>
        )}
      </div>
    </article>
  );
}
