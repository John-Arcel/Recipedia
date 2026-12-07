import type {
  KitchenInventoryItem,
  Recipe,
  RecipeIngredient,
  RecipeMatchAnalysis,
} from '../types.ts';

const IRREGULAR_SINGULARS: Record<string, string> = {
  tomatoes: 'tomato',
  potatoes: 'potato',
  leaves: 'leaf',
  loaves: 'loaf',
  halves: 'half',
  cloves: 'clove',
  berries: 'berry',
  blackberries: 'blackberry',
  blueberries: 'blueberry',
  strawberries: 'strawberry',
  raspberries: 'raspberry',
  cherries: 'cherry',
  anchovies: 'anchovy',
  radishes: 'radish',
  peaches: 'peach',
  scallions: 'scallion',
  shallots: 'shallot',
  eggs: 'egg',
  onions: 'onion',
  carrots: 'carrot',
  lemons: 'lemon',
  limes: 'lime',
  oranges: 'orange',
  avocados: 'avocado',
  peppers: 'pepper',
  apples: 'apple',
  bananas: 'banana',
  thighs: 'thigh',
  breasts: 'breast',
  fillets: 'fillet',
};

const UNIT_ALIASES: Record<string, string> = {
  c: 'cup',
  cup: 'cup',
  cups: 'cup',
  tbsp: 'tbsp',
  tablespoon: 'tbsp',
  tablespoons: 'tbsp',
  tbs: 'tbsp',
  tsp: 'tsp',
  teaspoon: 'tsp',
  teaspoons: 'tsp',
  ml: 'ml',
  milliliter: 'ml',
  milliliters: 'ml',
  l: 'l',
  liter: 'l',
  liters: 'l',
  g: 'g',
  gram: 'g',
  grams: 'g',
  kg: 'kg',
  kilogram: 'kg',
  kilograms: 'kg',
  oz: 'oz',
  ounce: 'oz',
  ounces: 'oz',
  lb: 'lb',
  lbs: 'lb',
  pound: 'lb',
  pounds: 'lb',
  pc: 'piece',
  pcs: 'piece',
  piece: 'piece',
  pieces: 'piece',
  whole: 'piece',
  unit: 'piece',
  units: 'piece',
  clove: 'clove',
  cloves: 'clove',
  slice: 'slice',
  slices: 'slice',
  pinch: 'pinch',
  pinches: 'pinch',
  bunch: 'bunch',
  bunches: 'bunch',
  can: 'can',
  cans: 'can',
  'to taste': 'to taste',
};

// Base unit conversions within compatible families (volume -> ml, weight -> g)
const VOLUME_TO_ML: Record<string, number> = {
  tsp: 4.92892,
  tbsp: 14.7868,
  cup: 236.588,
  ml: 1,
  l: 1000,
};

const WEIGHT_TO_G: Record<string, number> = {
  g: 1,
  kg: 1000,
  oz: 28.3495,
  lb: 453.592,
};

export function normalizeIngredientName(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .trim()
    .replace(/[,.;:()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return '';

  const words = cleaned.split(' ').map((word) => {
    if (IRREGULAR_SINGULARS[word]) {
      return IRREGULAR_SINGULARS[word];
    }
    if (word.length > 4 && word.endsWith('ies')) {
      return word.slice(0, -3) + 'y';
    }
    if (word.length > 4 && word.endsWith('es') && /(ches|shes|sses|xes|zes)$/.test(word)) {
      return word.slice(0, -2);
    }
    if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss') && !word.endsWith('us')) {
      return word.slice(0, -1);
    }
    return word;
  });

  return words.join(' ');
}

export function normalizeUnit(raw: string): string {
  const cleaned = raw.toLowerCase().trim().replace(/\./g, '');
  return UNIT_ALIASES[cleaned] ?? cleaned;
}

/**
 * Checks if available inventory quantity satisfies required recipe quantity.
 * Converts between compatible volume (ml/l/cup/tbsp/tsp) and weight (g/kg/oz/lb) units.
 * If units are incompatible (e.g., "cup" vs "g") or "to taste", falls back to conservative check:
 * - "to taste" or "pinch" requires any positive stock (> 0).
 * - Identical normalized units require available >= required.
 * - Incompatible measurable units cannot verify sufficient quantity, so returns false to keep strict filter accurate.
 */
export function hasSufficientQuantity(
  requiredQty: number,
  requiredUnitRaw: string,
  availableQty: number,
  availableUnitRaw: string
): boolean {
  if (availableQty <= 0) return false;
  if (requiredQty <= 0) return true;

  const reqUnit = normalizeUnit(requiredUnitRaw);
  const availUnit = normalizeUnit(availableUnitRaw);

  if (reqUnit === 'to taste' || reqUnit === 'pinch') {
    return availableQty > 0;
  }

  if (reqUnit === availUnit || (!reqUnit && !availUnit)) {
    return availableQty + 1e-6 >= requiredQty;
  }

  if (reqUnit in VOLUME_TO_ML && availUnit in VOLUME_TO_ML) {
    const reqMl = requiredQty * VOLUME_TO_ML[reqUnit];
    const availMl = availableQty * VOLUME_TO_ML[availUnit];
    return availMl + 1e-4 >= reqMl;
  }

  if (reqUnit in WEIGHT_TO_G && availUnit in WEIGHT_TO_G) {
    const reqG = requiredQty * WEIGHT_TO_G[reqUnit];
    const availG = availableQty * WEIGHT_TO_G[availUnit];
    return availG + 1e-4 >= reqG;
  }

  // Treat empty unit and 'piece' as compatible count units
  if ((reqUnit === '' || reqUnit === 'piece') && (availUnit === '' || availUnit === 'piece')) {
    return availableQty + 1e-6 >= requiredQty;
  }

  // Incompatible units (e.g. grams vs cups): prioritize accuracy over false positives
  return false;
}

export function analyzeRecipeAgainstInventory(
  recipe: Recipe,
  inventory: KitchenInventoryItem[]
): RecipeMatchAnalysis {
  const requiredIngredients = recipe.ingredients.filter((ing) => !ing.isOptional);

  // Build normalized lookup map from inventory
  const inventoryMap = new Map<string, KitchenInventoryItem[]>();
  for (const item of inventory) {
    const key = normalizeIngredientName(item.ingredientName);
    if (!key) continue;
    const list = inventoryMap.get(key) ?? [];
    list.push(item);
    inventoryMap.set(key, list);
  }

  const missingRequired: RecipeIngredient[] = [];
  const insufficientQuantity: RecipeMatchAnalysis['insufficientQuantity'] = [];
  let matchedRequiredCount = 0;

  for (const reqIng of requiredIngredients) {
    const key = normalizeIngredientName(reqIng.ingredientName);
    const matchingItems = inventoryMap.get(key);

    if (!matchingItems || matchingItems.length === 0) {
      missingRequired.push(reqIng);
      continue;
    }

    // Check if any matching inventory entry (or combined entries with same unit family) satisfies quantity
    const satisfied = matchingItems.some((item) =>
      hasSufficientQuantity(reqIng.quantity, reqIng.unit, item.quantity, item.unit)
    );

    if (satisfied) {
      matchedRequiredCount += 1;
    } else {
      missingRequired.push(reqIng);
      insufficientQuantity.push({
        ingredient: reqIng,
        availableQuantity: matchingItems[0].quantity,
        availableUnit: matchingItems[0].unit,
      });
    }
  }

  const canMakeStrictly =
    requiredIngredients.length > 0 && missingRequired.length === 0;

  return {
    recipe,
    canMakeStrictly,
    requiredCount: requiredIngredients.length,
    matchedRequiredCount,
    missingRequired,
    insufficientQuantity,
  };
}

export function formatScaledQuantity(quantity: number, scale: number): string {
  const scaled = quantity * scale;
  if (!Number.isFinite(scaled) || scaled <= 0) return '0';
  if (Math.abs(scaled - Math.round(scaled)) < 0.01) {
    return String(Math.round(scaled));
  }
  const rounded = Math.round(scaled * 100) / 100;
  return String(rounded).replace(/\.?0+$/, '');
}
