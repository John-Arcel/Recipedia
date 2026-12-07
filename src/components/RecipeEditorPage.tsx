import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { ArrowDown, ArrowLeft, ArrowUp, Plus, Trash2, Upload } from 'lucide-react';
import {
  COMMON_UNITS,
  RECIPE_CATEGORIES,
  RECIPE_DIFFICULTIES,
  type ImportedRecipeDraft,
  type Recipe,
  type RecipeCategory,
  type RecipeDifficulty,
  type RecipeIngredient,
  type RecipeStep,
} from '../types.ts';
import { uploadsApi, type RecipePayload } from '../lib/api.ts';
import { RecipeImage } from './RecipeImage.tsx';

interface RecipeEditorPageProps {
  initialRecipe?: Recipe | null;
  importedDraft?: ImportedRecipeDraft | null;
  onSave: (payload: RecipePayload, existingId?: string) => Promise<void>;
  onCancel: () => void;
}

export function RecipeEditorPage({
  initialRecipe,
  importedDraft,
  onSave,
  onCancel,
}: RecipeEditorPageProps) {
  const source = initialRecipe ?? importedDraft;

  const [title, setTitle] = useState(source?.title ?? '');
  const [description, setDescription] = useState(source?.description ?? '');
  const [imageUrl, setImageUrl] = useState(source?.imageUrl ?? '');
  const [category, setCategory] = useState<RecipeCategory>(
    source?.category ?? 'Dinner'
  );
  const [difficulty, setDifficulty] = useState<RecipeDifficulty>(
    source?.difficulty ?? 'Easy'
  );
  const [prepTime, setPrepTime] = useState(String(source?.prepTime ?? 15));
  const [cookTime, setCookTime] = useState(String(source?.cookTime ?? 25));
  const [servings, setServings] = useState(String(source?.servings ?? 4));
  const [calories, setCalories] = useState(
    source?.calories !== null && source?.calories !== undefined
      ? String(source.calories)
      : ''
  );
  const [sourceUrl, setSourceUrl] = useState(source?.sourceUrl ?? '');

  const [ingredients, setIngredients] = useState<RecipeIngredient[]>(
    source?.ingredients && source.ingredients.length > 0
      ? source.ingredients.map((i) => ({ ...i }))
      : [{ ingredientName: '', quantity: 1, unit: 'pieces', isOptional: false }]
  );

  const [steps, setSteps] = useState<RecipeStep[]>(
    source?.steps && source.steps.length > 0
      ? source.steps.map((s) => ({ ...s }))
      : [{ stepNumber: 1, instruction: '' }]
  );

  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Please choose a JPEG, PNG, or WebP image file.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Image must be 5 MB or smaller.');
      return;
    }

    setError(null);
    setUploading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Could not read selected file.'));
        reader.readAsDataURL(file);
      });
      const res = await uploadsApi.uploadImage(dataUrl);
      setImageUrl(res.url);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const addIngredientRow = () => {
    setIngredients((prev) => [
      ...prev,
      { ingredientName: '', quantity: 1, unit: 'pieces', isOptional: false },
    ]);
  };

  const removeIngredientRow = (index: number) => {
    setIngredients((prev) =>
      prev.length > 1 ? prev.filter((_, i) => i !== index) : prev
    );
  };

  const updateIngredient = (
    index: number,
    patch: Partial<RecipeIngredient>
  ) => {
    setIngredients((prev) =>
      prev.map((item, i) => (i === index ? { ...item, ...patch } : item))
    );
  };

  const addStepRow = () => {
    setSteps((prev) => [
      ...prev,
      { stepNumber: prev.length + 1, instruction: '' },
    ]);
  };

  const removeStepRow = (index: number) => {
    setSteps((prev) =>
      prev.length > 1
        ? prev
            .filter((_, i) => i !== index)
            .map((s, idx) => ({ ...s, stepNumber: idx + 1 }))
        : prev
    );
  };

  const moveStep = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= steps.length) return;
    setSteps((prev) => {
      const copy = [...prev];
      const temp = copy[index];
      copy[index] = copy[target];
      copy[target] = temp;
      return copy.map((s, idx) => ({ ...s, stepNumber: idx + 1 }));
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError('Recipe title is required.');
      return;
    }

    const validIngredients = ingredients.filter(
      (i) => i.ingredientName.trim().length > 0
    );
    if (validIngredients.length === 0) {
      setError('Please include at least one ingredient.');
      return;
    }

    const validSteps = steps
      .filter((s) => s.instruction.trim().length > 0)
      .map((s, idx) => ({ stepNumber: idx + 1, instruction: s.instruction.trim() }));
    if (validSteps.length === 0) {
      setError('Please include at least one instruction step.');
      return;
    }

    setSaving(true);
    try {
      await onSave(
        {
          title: title.trim(),
          description: description.trim(),
          imageUrl: imageUrl.trim(),
          category,
          difficulty,
          prepTime: Math.max(0, Number(prepTime) || 0),
          cookTime: Math.max(0, Number(cookTime) || 0),
          servings: Math.max(1, Number(servings) || 1),
          calories: calories.trim() ? Math.max(0, Number(calories) || 0) : null,
          sourceUrl: sourceUrl.trim() || null,
          ingredients: validIngredients.map((i) => ({
            ingredientName: i.ingredientName.trim(),
            quantity: Number(i.quantity) >= 0 ? Number(i.quantity) : 1,
            unit: i.unit.trim(),
            isOptional: Boolean(i.isOptional),
          })),
          steps: validSteps,
        },
        initialRecipe?.id
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save recipe.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="max-w-4xl mx-auto space-y-8 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5DEC9] pb-5">
        <div>
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 text-sm text-[#5C554B] hover:text-[#221F1B] cursor-pointer mb-2"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
          <h1 className="font-serif text-3xl font-semibold text-[#221F1B]">
            {initialRecipe
              ? 'Edit Recipe'
              : importedDraft
              ? 'Review Imported Recipe'
              : 'Create New Recipe'}
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-sm font-medium text-[#221F1B] bg-[#F3EFE7] hover:bg-[#E5DEC9] rounded-lg cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || uploading}
            className="px-5 py-2 text-sm font-medium text-white bg-[#4A5D3F] hover:bg-[#3D4E33] rounded-lg cursor-pointer disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Recipe'}
          </button>
        </div>
      </div>

      {importedDraft?.extractionWarnings && importedDraft.extractionWarnings.length > 0 && (
        <div className="px-4 py-3 rounded-xl bg-[#F3EFE7] border border-[#E5DEC9] text-sm text-[#5C554B] space-y-1">
          {importedDraft.extractionWarnings.map((w, idx) => (
            <p key={idx}>{w}</p>
          ))}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="px-4 py-3 rounded-xl bg-[#B56345]/10 border border-[#B56345]/30 text-sm text-[#8F4329]"
        >
          {error}
        </div>
      )}

      {/* Section 1: Basic Information */}
      <section className="bg-white border border-[#E5DEC9] rounded-xl p-6 space-y-5">
        <h2 className="font-serif text-xl font-semibold text-[#221F1B]">
          Basic Information
        </h2>

        <div>
          <label className="block text-sm font-medium text-[#221F1B] mb-1.5">
            Recipe Title
          </label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Brown Butter Sage Gnocchi"
            className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E5DEC9] rounded-lg focus:outline-none focus:border-[#4A5D3F]"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-[#221F1B] mb-1.5">
            Description
          </label>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="A brief note on flavors, texture, or serving suggestions..."
            className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E5DEC9] rounded-lg focus:outline-none focus:border-[#4A5D3F]"
          />
        </div>

        {sourceUrl && (
          <div>
            <label className="block text-sm font-medium text-[#221F1B] mb-1.5">
              Source URL
            </label>
            <input
              type="url"
              value={sourceUrl}
              onChange={(e) => setSourceUrl(e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E5DEC9] rounded-lg text-[#5C554B]"
            />
          </div>
        )}
      </section>

      {/* Section 2: Cover Image */}
      <section className="bg-white border border-[#E5DEC9] rounded-xl p-6 space-y-4">
        <h2 className="font-serif text-xl font-semibold text-[#221F1B]">
          Cover Image
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
          <div className="sm:col-span-5 aspect-[4/3] rounded-xl overflow-hidden border border-[#E5DEC9] bg-[#F3EFE7]">
            <RecipeImage src={imageUrl} alt={title || 'Recipe cover preview'} className="w-full h-full" />
          </div>
          <div className="sm:col-span-7 space-y-3">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileUpload}
              className="hidden"
            />
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#221F1B] bg-[#F3EFE7] hover:bg-[#E5DEC9] border border-[#E5DEC9] rounded-lg cursor-pointer"
              >
                <Upload className="w-4 h-4 text-[#4A5D3F]" />
                <span>{uploading ? 'Uploading...' : 'Upload Image'}</span>
              </button>
              {imageUrl && (
                <button
                  type="button"
                  onClick={() => setImageUrl('')}
                  className="px-3 py-2 text-xs font-medium text-[#B56345] hover:underline cursor-pointer"
                >
                  Remove image
                </button>
              )}
            </div>
            <div>
              <label className="block text-xs text-[#5C554B] mb-1">
                Or paste an image URL
              </label>
              <input
                type="text"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-[#E5DEC9] rounded-lg focus:outline-none focus:border-[#4A5D3F]"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Cooking Information */}
      <section className="bg-white border border-[#E5DEC9] rounded-xl p-6 space-y-5">
        <h2 className="font-serif text-xl font-semibold text-[#221F1B]">
          Cooking Information
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-[#221F1B] mb-1">
              Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as RecipeCategory)}
              className="w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-[#E5DEC9] rounded-lg"
            >
              {RECIPE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#221F1B] mb-1">
              Difficulty
            </label>
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as RecipeDifficulty)}
              className="w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-[#E5DEC9] rounded-lg"
            >
              {RECIPE_DIFFICULTIES.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#221F1B] mb-1">
              Servings
            </label>
            <input
              type="number"
              min="1"
              max="100"
              required
              value={servings}
              onChange={(e) => setServings(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#FAF8F4] border border-[#E5DEC9] rounded-lg"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[#221F1B] mb-1">
              Prep Time (min)
            </label>
            <input
              type="number"
              min="0"
              required
              value={prepTime}
              onChange={(e) => setPrepTime(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#FAF8F4] border border-[#E5DEC9] rounded-lg"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[#221F1B] mb-1">
              Cook Time (min)
            </label>
            <input
              type="number"
              min="0"
              required
              value={cookTime}
              onChange={(e) => setCookTime(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#FAF8F4] border border-[#E5DEC9] rounded-lg"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[#221F1B] mb-1">
              Calories (optional)
            </label>
            <input
              type="number"
              min="0"
              value={calories}
              onChange={(e) => setCalories(e.target.value)}
              placeholder="e.g., 420"
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#FAF8F4] border border-[#E5DEC9] rounded-lg"
            />
          </div>
        </div>
      </section>

      {/* Section 4: Ingredients */}
      <section className="bg-white border border-[#E5DEC9] rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-xl font-semibold text-[#221F1B]">
            Ingredients
          </h2>
          <button
            type="button"
            onClick={addIngredientRow}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#4A5D3F] bg-[#F3EFE7] hover:bg-[#E5DEC9] rounded-lg cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Ingredient</span>
          </button>
        </div>

        <datalist id="editor-units">
          {COMMON_UNITS.map((u) => (
            <option key={u} value={u} />
          ))}
        </datalist>

        <div className="space-y-3">
          {ingredients.map((ing, idx) => (
            <div
              key={idx}
              className="grid grid-cols-12 gap-2.5 items-center bg-[#FAF8F4] p-3 rounded-lg border border-[#E5DEC9]/70"
            >
              <input
                type="number"
                step="any"
                min="0"
                aria-label="Quantity"
                value={ing.quantity}
                onChange={(e) =>
                  updateIngredient(idx, { quantity: Number(e.target.value) })
                }
                className="col-span-3 sm:col-span-2 px-2.5 py-2 text-sm font-mono tabular-nums bg-white border border-[#E5DEC9] rounded-lg"
              />
              <input
                list="editor-units"
                aria-label="Unit"
                value={ing.unit}
                onChange={(e) => updateIngredient(idx, { unit: e.target.value })}
                placeholder="unit"
                className="col-span-4 sm:col-span-2 px-2.5 py-2 text-sm bg-white border border-[#E5DEC9] rounded-lg"
              />
              <input
                type="text"
                aria-label="Ingredient name"
                value={ing.ingredientName}
                onChange={(e) =>
                  updateIngredient(idx, { ingredientName: e.target.value })
                }
                placeholder="Ingredient name (e.g., all-purpose flour)"
                className="col-span-12 sm:col-span-5 px-3 py-2 text-sm bg-white border border-[#E5DEC9] rounded-lg"
              />
              <label className="col-span-9 sm:col-span-2 flex items-center gap-1.5 text-xs text-[#5C554B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={ing.isOptional}
                  onChange={(e) =>
                    updateIngredient(idx, { isOptional: e.target.checked })
                  }
                  className="accent-[#4A5D3F]"
                />
                <span>Optional</span>
              </label>
              <button
                type="button"
                onClick={() => removeIngredientRow(idx)}
                aria-label="Remove ingredient"
                className="col-span-3 sm:col-span-1 p-2 text-[#5C554B] hover:text-[#B56345] justify-self-end cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Section 5: Instructions */}
      <section className="bg-white border border-[#E5DEC9] rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-xl font-semibold text-[#221F1B]">
            Instructions
          </h2>
          <button
            type="button"
            onClick={addStepRow}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#4A5D3F] bg-[#F3EFE7] hover:bg-[#E5DEC9] rounded-lg cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Step</span>
          </button>
        </div>

        <div className="space-y-3">
          {steps.map((step, idx) => (
            <div
              key={idx}
              className="flex items-start gap-3 bg-[#FAF8F4] p-3.5 rounded-lg border border-[#E5DEC9]/70"
            >
              <span className="font-mono text-xs font-medium text-[#4A5D3F] pt-2.5 shrink-0 tabular-nums">
                {String(idx + 1).padStart(2, '0')}.
              </span>
              <textarea
                rows={2}
                value={step.instruction}
                onChange={(e) => {
                  const val = e.target.value;
                  setSteps((prev) =>
                    prev.map((s, i) => (i === idx ? { ...s, instruction: val } : s))
                  );
                }}
                placeholder="Describe this cooking step clearly..."
                className="flex-1 px-3 py-2 text-sm bg-white border border-[#E5DEC9] rounded-lg focus:outline-none focus:border-[#4A5D3F]"
              />
              <div className="flex flex-col gap-1 shrink-0">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveStep(idx, -1)}
                  aria-label="Move step up"
                  className="p-1 text-[#5C554B] hover:text-[#221F1B] disabled:opacity-30 cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === steps.length - 1}
                  onClick={() => moveStep(idx, 1)}
                  aria-label="Move step down"
                  className="p-1 text-[#5C554B] hover:text-[#221F1B] disabled:opacity-30 cursor-pointer"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => removeStepRow(idx)}
                  aria-label="Delete step"
                  className="p-1 text-[#5C554B] hover:text-[#B56345] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </form>
  );
}
