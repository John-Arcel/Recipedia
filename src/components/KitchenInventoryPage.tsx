import { useMemo, useState, type FormEvent } from 'react';
import { Edit2, Minus, Package, Plus, Search, Sparkles, Trash2, X } from 'lucide-react';
import {
  COMMON_UNITS,
  INVENTORY_CATEGORIES,
  type InventoryCategory,
  type KitchenInventoryItem,
} from '../types.ts';
import type { InventoryPayload } from '../lib/api.ts';
import { ConfirmDialog } from './Toast.tsx';

interface KitchenInventoryPageProps {
  items: KitchenInventoryItem[];
  loading: boolean;
  onAdd: (payload: InventoryPayload) => Promise<void>;
  onUpdate: (id: string, payload: InventoryPayload) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onAddStarter: () => Promise<void>;
  onExploreWhatIHave: () => void;
}

export function KitchenInventoryPage({
  items,
  loading,
  onAdd,
  onUpdate,
  onDelete,
  onAddStarter,
  onExploreWhatIHave,
}: KitchenInventoryPageProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | InventoryCategory>('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<KitchenInventoryItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<KitchenInventoryItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [ingredientName, setIngredientName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('pieces');
  const [category, setCategory] = useState<InventoryCategory>('Vegetables');

  const openAddModal = () => {
    setEditingItem(null);
    setIngredientName('');
    setQuantity('1');
    setUnit('pieces');
    setCategory('Vegetables');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (item: KitchenInventoryItem) => {
    setEditingItem(item);
    setIngredientName(item.ingredientName);
    setQuantity(String(item.quantity));
    setUnit(item.unit || 'pieces');
    setCategory(item.category);
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const qtyNum = Number(quantity);
    if (!ingredientName.trim()) {
      setFormError('Please enter an ingredient name.');
      return;
    }
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      setFormError('Quantity must be greater than zero.');
      return;
    }

    setBusy(true);
    try {
      const payload: InventoryPayload = {
        ingredientName: ingredientName.trim(),
        quantity: qtyNum,
        unit: unit.trim(),
        category,
      };
      if (editingItem) {
        await onUpdate(editingItem.id, payload);
      } else {
        await onAdd(payload);
      }
      setModalOpen(false);
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Unable to save ingredient.');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickAdjust = async (item: KitchenInventoryItem, delta: number) => {
    const nextQty = Math.round((item.quantity + delta) * 100) / 100;
    if (nextQty <= 0) {
      setDeleteTarget(item);
      return;
    }
    await onUpdate(item.id, {
      ingredientName: item.ingredientName,
      quantity: nextQty,
      unit: item.unit,
      category: item.category,
    });
  };

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (categoryFilter !== 'All' && item.category !== categoryFilter) return false;
      if (q && !item.ingredientName.toLowerCase().includes(q) && !item.category.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [items, search, categoryFilter]);

  const groupedByCategory = useMemo(() => {
    const map = new Map<InventoryCategory, KitchenInventoryItem[]>();
    for (const item of filteredItems) {
      const list = map.get(item.category) ?? [];
      list.push(item);
      map.set(item.category, list);
    }
    return Array.from(map.entries());
  }, [filteredItems]);

  return (
    <div className="space-y-7">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#E5DEC9] pb-6">
        <div>
          <p className="text-xs uppercase tracking-widest text-[#4A5D3F] font-medium">
            Pantry &amp; Fridge
          </p>
          <h1 className="mt-1.5 font-serif text-3xl font-semibold text-[#221F1B]">
            Kitchen Inventory
          </h1>
          <p className="mt-1.5 text-sm text-[#5C554B] max-w-2xl">
            Keep track of the ingredients you currently have on hand so What I Have gives accurate meal matches.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {items.length > 0 && (
            <button
              type="button"
              onClick={onExploreWhatIHave}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#221F1B] bg-[#F3EFE7] hover:bg-[#E5DEC9] border border-[#E5DEC9] rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4 text-[#4A5D3F]" />
              <span>See What I Can Cook</span>
            </button>
          )}
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-white bg-[#4A5D3F] hover:bg-[#3D4E33] rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Add Ingredient</span>
          </button>
        </div>
      </div>

      {/* Search & Category Tabs */}
      <div className="space-y-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-[#5C554B] absolute left-3 top-2.5 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search kitchen ingredients..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E5DEC9] rounded-lg focus:outline-none focus:border-[#4A5D3F]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCategoryFilter('All')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap ${
              categoryFilter === 'All'
                ? 'bg-[#221F1B] text-white'
                : 'bg-white border border-[#E5DEC9] text-[#5C554B] hover:text-[#221F1B]'
            }`}
          >
            All ({items.length})
          </button>
          {INVENTORY_CATEGORIES.map((cat) => {
            const count = items.filter((i) => i.category === cat).length;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap ${
                  categoryFilter === cat
                    ? 'bg-[#221F1B] text-white'
                    : 'bg-white border border-[#E5DEC9] text-[#5C554B] hover:text-[#221F1B]'
                }`}
              >
                {cat} {count > 0 ? `(${count})` : ''}
              </button>
            );
          })}
        </div>
      </div>

      {/* Inventory List */}
      {loading ? (
        <div className="space-y-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-16 bg-white border border-[#E5DEC9] rounded-xl animate-pulse"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white border border-[#E5DEC9] rounded-xl p-12 text-center">
          <Package className="w-8 h-8 text-[#5C554B]/60 mx-auto" />
          <h3 className="mt-3 font-serif text-xl font-semibold text-[#221F1B]">
            Your kitchen inventory is empty
          </h3>
          <p className="mt-2 text-sm text-[#5C554B] max-w-md mx-auto">
            Add the ingredients you have at home—or populate a basic starter pantry of eggs, flour, milk, butter, and spices to get started immediately.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={openAddModal}
              className="px-4 py-2 text-sm font-medium text-white bg-[#4A5D3F] hover:bg-[#3D4E33] rounded-lg cursor-pointer"
            >
              Add First Ingredient
            </button>
            <button
              type="button"
              onClick={onAddStarter}
              className="px-4 py-2 text-sm font-medium text-[#221F1B] bg-[#F3EFE7] hover:bg-[#E5DEC9] rounded-lg cursor-pointer"
            >
              Add Starter Pantry
            </button>
          </div>
        </div>
      ) : groupedByCategory.length === 0 ? (
        <div className="bg-white border border-[#E5DEC9] rounded-xl p-10 text-center">
          <p className="text-sm text-[#5C554B]">No ingredients match your search or category filter.</p>
        </div>
      ) : (
        <div className="space-y-8">
          {groupedByCategory.map(([cat, catItems]) => (
            <section key={cat}>
              <h2 className="font-serif text-xl font-semibold text-[#221F1B] mb-3">
                {cat}
              </h2>
              <div className="bg-white border border-[#E5DEC9] rounded-xl divide-y divide-[#E5DEC9]">
                {catItems.map((item) => (
                  <div
                    key={item.id}
                    className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FAF8F4]/70 transition-colors"
                  >
                    <div>
                      <p className="text-sm font-medium text-[#221F1B]">
                        {item.ingredientName}
                      </p>
                      <p className="text-xs text-[#5C554B] mt-0.5">
                        Updated {new Date(item.updatedAt).toLocaleDateString()}
                      </p>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-4">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleQuickAdjust(item, -1)}
                          aria-label={`Decrease ${item.ingredientName} quantity`}
                          className="w-8 h-8 rounded-lg bg-[#F3EFE7] hover:bg-[#E5DEC9] flex items-center justify-center text-[#221F1B] cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="min-w-[84px] text-center text-sm font-mono tabular-nums text-[#221F1B]">
                          {item.quantity} {item.unit}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleQuickAdjust(item, 1)}
                          aria-label={`Increase ${item.ingredientName} quantity`}
                          className="w-8 h-8 rounded-lg bg-[#F3EFE7] hover:bg-[#E5DEC9] flex items-center justify-center text-[#221F1B] cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          aria-label={`Edit ${item.ingredientName}`}
                          className="p-2 text-[#5C554B] hover:text-[#221F1B] rounded-lg hover:bg-[#F3EFE7] cursor-pointer"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          aria-label={`Delete ${item.ingredientName}`}
                          className="p-2 text-[#5C554B] hover:text-[#B56345] rounded-lg hover:bg-[#F3EFE7] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#221F1B]/45 px-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-[#FAF8F4] border border-[#E5DEC9] rounded-xl max-w-md w-full p-6 shadow-lg">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-xl font-semibold text-[#221F1B]">
                {editingItem ? 'Edit Ingredient' : 'Add Kitchen Ingredient'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-[#5C554B] hover:text-[#221F1B]"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="mt-4 px-3.5 py-2.5 rounded-lg bg-[#B56345]/10 border border-[#B56345]/30 text-xs text-[#8F4329]">
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <label className="block text-sm font-medium text-[#221F1B] mb-1">
                  Ingredient Name
                </label>
                <input
                  type="text"
                  required
                  value={ingredientName}
                  onChange={(e) => setIngredientName(e.target.value)}
                  placeholder="e.g., Eggs, Tomatoes, Olive Oil"
                  className="w-full px-3.5 py-2 text-sm bg-white border border-[#E5DEC9] rounded-lg focus:outline-none focus:border-[#4A5D3F]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-[#221F1B] mb-1">
                    Quantity
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    required
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm bg-white border border-[#E5DEC9] rounded-lg font-mono tabular-nums focus:outline-none focus:border-[#4A5D3F]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#221F1B] mb-1">
                    Unit
                  </label>
                  <input
                    list="recipedia-units"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder="pieces, g, ml, cups"
                    className="w-full px-3.5 py-2 text-sm bg-white border border-[#E5DEC9] rounded-lg focus:outline-none focus:border-[#4A5D3F]"
                  />
                  <datalist id="recipedia-units">
                    {COMMON_UNITS.map((u) => (
                      <option key={u} value={u} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-[#221F1B] mb-1">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as InventoryCategory)}
                  className="w-full px-3.5 py-2 text-sm bg-white border border-[#E5DEC9] rounded-lg focus:outline-none focus:border-[#4A5D3F]"
                >
                  {INVENTORY_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-[#221F1B] bg-[#F3EFE7] hover:bg-[#E5DEC9] rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2 text-sm font-medium text-white bg-[#4A5D3F] hover:bg-[#3D4E33] rounded-lg cursor-pointer disabled:opacity-60"
                >
                  {busy ? 'Saving...' : editingItem ? 'Save Changes' : 'Add Ingredient'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove ingredient?"
        message={
          deleteTarget
            ? `Are you sure you want to remove ${deleteTarget.ingredientName} from your kitchen inventory?`
            : ''
        }
        confirmLabel="Remove"
        busy={busy}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          setBusy(true);
          try {
            await onDelete(deleteTarget.id);
            setDeleteTarget(null);
          } finally {
            setBusy(false);
          }
        }}
      />
    </div>
  );
}
