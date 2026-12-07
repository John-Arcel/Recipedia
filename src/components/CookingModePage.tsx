import { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, CheckCircle2, ListChecks, X } from 'lucide-react';
import type { Recipe } from '../types.ts';
import { formatScaledQuantity } from '../lib/ingredientMatcher.ts';

interface CookingModePageProps {
  recipe: Recipe;
  servings: number;
  onExit: () => void;
}

export function CookingModePage({
  recipe,
  servings,
  onExit,
}: CookingModePageProps) {
  const [currentStepIdx, setCurrentStepIdx] = useState(0);
  const [completedSteps, setCompletedSteps] = useState<Set<number>>(new Set());
  const [checkedIngredients, setCheckedIngredients] = useState<Set<number>>(new Set());
  const [showIngredientsMobile, setShowIngredientsMobile] = useState(false);

  const totalSteps = recipe.steps.length;
  const isFinished = currentStepIdx >= totalSteps;
  const activeStep = !isFinished ? recipe.steps[currentStepIdx] : null;
  const scaleFactor = servings / Math.max(1, recipe.servings);

  const progressPercent = isFinished
    ? 100
    : Math.round(((currentStepIdx + 1) / Math.max(1, totalSteps)) * 100);

  const toggleIngredient = (idx: number) => {
    setCheckedIngredients((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const toggleStepDone = (stepNum: number) => {
    setCompletedSteps((prev) => {
      const next = new Set(prev);
      if (next.has(stepNum)) next.delete(stepNum);
      else next.add(stepNum);
      return next;
    });
  };

  const handleNext = () => {
    if (activeStep) {
      setCompletedSteps((prev) => new Set(prev).add(activeStep.stepNumber));
    }
    setCurrentStepIdx((idx) => Math.min(totalSteps, idx + 1));
  };

  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#221F1B] flex flex-col">
      {/* Minimal Distraction-Free Header */}
      <header className="border-b border-[#E5DEC9] bg-white px-5 sm:px-8 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs uppercase tracking-widest text-[#4A5D3F] font-medium">
              Cooking Mode · {servings} {servings === 1 ? 'serving' : 'servings'}
            </p>
            <h1 className="font-serif text-lg sm:text-xl font-semibold text-[#221F1B] truncate">
              {recipe.title}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowIngredientsMobile((v) => !v)}
              className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#F3EFE7] border border-[#E5DEC9] rounded-lg cursor-pointer"
            >
              <ListChecks className="w-4 h-4 text-[#4A5D3F]" />
              <span>Ingredients</span>
            </button>
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-[#221F1B] bg-[#F3EFE7] hover:bg-[#E5DEC9] rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>Exit Cooking Mode</span>
            </button>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="max-w-6xl mx-auto mt-3">
          <div className="h-1.5 w-full bg-[#E5DEC9] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#4A5D3F] transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <div className="flex-1 max-w-6xl w-full mx-auto px-5 sm:px-8 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Step Area */}
        <div className="lg:col-span-8 flex flex-col justify-between bg-white border border-[#E5DEC9] rounded-2xl p-6 sm:p-10">
          {isFinished ? (
            <div className="my-auto text-center py-10 space-y-4">
              <CheckCircle2 className="w-12 h-12 text-[#4A5D3F] mx-auto" />
              <h2 className="font-serif text-3xl font-semibold text-[#221F1B]">
                Dish Complete
              </h2>
              <p className="text-base text-[#5C554B] max-w-md mx-auto">
                You completed all {totalSteps} steps for {recipe.title}. Serve warm and enjoy.
              </p>
              <div className="pt-4 flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setCurrentStepIdx(0)}
                  className="px-5 py-3 text-sm font-medium bg-[#F3EFE7] hover:bg-[#E5DEC9] rounded-lg cursor-pointer"
                >
                  Review Steps
                </button>
                <button
                  type="button"
                  onClick={onExit}
                  className="px-6 py-3 text-sm font-medium text-white bg-[#4A5D3F] hover:bg-[#3D4E33] rounded-lg cursor-pointer"
                >
                  Return to Recipe
                </button>
              </div>
            </div>
          ) : activeStep ? (
            <>
              <div>
                <div className="flex items-center justify-between gap-4">
                  <span className="font-mono text-sm font-medium text-[#4A5D3F] tabular-nums">
                    Step {currentStepIdx + 1} of {totalSteps}
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleStepDone(activeStep.stepNumber)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                      completedSteps.has(activeStep.stepNumber)
                        ? 'bg-[#4A5D3F] border-[#4A5D3F] text-white'
                        : 'bg-[#FAF8F4] border-[#E5DEC9] text-[#5C554B] hover:text-[#221F1B]'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>
                      {completedSteps.has(activeStep.stepNumber)
                        ? 'Completed'
                        : 'Mark step done'}
                    </span>
                  </button>
                </div>

                <p className="mt-8 text-xl sm:text-2xl lg:text-[26px] text-[#221F1B] leading-relaxed font-normal">
                  {activeStep.instruction}
                </p>
              </div>

              {/* Touch-Friendly Navigation */}
              <div className="mt-12 pt-6 border-t border-[#E5DEC9] flex items-center justify-between gap-4">
                <button
                  type="button"
                  disabled={currentStepIdx === 0}
                  onClick={() => setCurrentStepIdx((i) => Math.max(0, i - 1))}
                  className="inline-flex items-center gap-2 px-5 py-3.5 text-sm font-medium bg-[#F3EFE7] hover:bg-[#E5DEC9] disabled:opacity-40 rounded-xl cursor-pointer min-h-[44px]"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Previous Step</span>
                </button>

                <button
                  type="button"
                  onClick={handleNext}
                  className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-medium text-white bg-[#4A5D3F] hover:bg-[#3D4E33] rounded-xl cursor-pointer min-h-[44px]"
                >
                  <span>
                    {currentStepIdx === totalSteps - 1 ? 'Finish Cooking' : 'Next Step'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </>
          ) : null}
        </div>

        {/* Ingredient Checklist Sidebar */}
        <aside
          className={`lg:col-span-4 bg-white border border-[#E5DEC9] rounded-2xl p-6 ${
            showIngredientsMobile ? 'block' : 'hidden lg:block'
          }`}
        >
          <h2 className="font-serif text-xl font-semibold text-[#221F1B]">
            Ingredients Checklist
          </h2>
          <p className="mt-1 text-xs text-[#5C554B]">
            Tap each item as you measure and prep it.
          </p>

          <ul className="mt-4 divide-y divide-[#E5DEC9]">
            {recipe.ingredients.map((ing, idx) => {
              const checked = checkedIngredients.has(idx);
              return (
                <li key={idx}>
                  <button
                    type="button"
                    onClick={() => toggleIngredient(idx)}
                    className="w-full py-3 flex items-start gap-3 text-left cursor-pointer"
                  >
                    <span
                      className={`mt-0.5 w-5 h-5 rounded border flex items-center justify-center shrink-0 ${
                        checked
                          ? 'bg-[#4A5D3F] border-[#4A5D3F] text-white'
                          : 'border-[#C9BFA9]'
                      }`}
                    >
                      {checked && <Check className="w-3.5 h-3.5" />}
                    </span>
                    <span
                      className={`text-sm leading-snug ${
                        checked ? 'line-through text-[#5C554B]' : 'text-[#221F1B]'
                      }`}
                    >
                      <span className="font-mono tabular-nums font-medium">
                        {formatScaledQuantity(ing.quantity, scaleFactor)} {ing.unit}
                      </span>{' '}
                      {ing.ingredientName}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>
      </div>
    </div>
  );
}
