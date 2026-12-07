import { useState, type FormEvent } from 'react';
import { Link2, X } from 'lucide-react';
import type { ImportedRecipeDraft } from '../types.ts';
import { importerApi } from '../lib/api.ts';

interface RecipeImporterModalProps {
  open: boolean;
  onClose: () => void;
  onExtracted: (draft: ImportedRecipeDraft) => void;
  onManualEntry: () => void;
}

export function RecipeImporterModal({
  open,
  onClose,
  onExtracted,
  onManualEntry,
}: RecipeImporterModalProps) {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleImport = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmed = url.trim();
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        setError('Please enter a valid web address beginning with https:// or http://.');
        return;
      }
    } catch {
      setError('Please enter a valid recipe URL.');
      return;
    }

    setLoading(true);
    try {
      const res = await importerApi.importFromUrl(trimmed);
      setUrl('');
      onExtracted(res.draft);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not extract a recipe from this website. You can enter it manually instead.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#221F1B]/45 px-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="importer-modal-title"
    >
      <div className="bg-[#FAF8F4] border border-[#E5DEC9] rounded-2xl max-w-lg w-full p-6 sm:p-7 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#F3EFE7] border border-[#E5DEC9] flex items-center justify-center text-[#4A5D3F]">
              <Link2 className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="importer-modal-title"
                className="font-serif text-xl font-semibold text-[#221F1B]"
              >
                Import Recipe from URL
              </h2>
              <p className="text-xs text-[#5C554B] mt-0.5">
                Extracts Schema.org recipe data into an editable preview.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#5C554B] hover:text-[#221F1B]"
            aria-label="Close import dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleImport} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="import-url-input"
              className="block text-sm font-medium text-[#221F1B] mb-1.5"
            >
              Recipe Webpage URL
            </label>
            <input
              id="import-url-input"
              type="url"
              required
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com/recipes/roasted-tomato-pasta"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E5DEC9] rounded-lg focus:outline-none focus:border-[#4A5D3F]"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="p-4 rounded-xl bg-[#B56345]/10 border border-[#B56345]/30 text-sm text-[#8F4329] space-y-2.5"
            >
              <p>{error}</p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onManualEntry();
                }}
                className="text-xs font-medium text-[#221F1B] underline cursor-pointer"
              >
                Enter recipe manually instead
              </button>
            </div>
          )}

          <div className="pt-2 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                onClose();
                onManualEntry();
              }}
              className="text-xs font-medium text-[#5C554B] hover:text-[#221F1B] cursor-pointer"
            >
              Write manually instead
            </button>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                disabled={loading}
                className="px-4 py-2 text-sm font-medium text-[#221F1B] bg-[#F3EFE7] hover:bg-[#E5DEC9] rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="px-5 py-2 text-sm font-medium text-white bg-[#4A5D3F] hover:bg-[#3D4E33] rounded-lg cursor-pointer disabled:opacity-60"
              >
                {loading ? 'Extracting...' : 'Import Recipe'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
