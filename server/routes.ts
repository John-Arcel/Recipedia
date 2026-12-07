import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response, Router } from 'express';
import { db } from './db.ts';
import { attachOptionalUser, requireAuth, type AuthRequest } from './auth.ts';
import {
  INVENTORY_CATEGORIES,
  RECIPE_CATEGORIES,
  RECIPE_DIFFICULTIES,
  type InventoryCategory,
  type KitchenInventoryItem,
  type Recipe,
  type RecipeCategory,
  type RecipeDifficulty,
  type RecipeIngredient,
  type RecipeStep,
} from '../src/types.ts';

const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const ALLOWED_IMAGE_MIMES: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

interface RawRecipeRow {
  id: string;
  user_id: string | null;
  is_public: number;
  title: string;
  description: string;
  image_url: string;
  category: string;
  difficulty: string;
  prep_time: number;
  cook_time: number;
  servings: number;
  calories: number | null;
  source_url: string | null;
  created_at: string;
  updated_at: string;
}

function hydrateRecipes(rows: RawRecipeRow[], currentUserId?: string): Recipe[] {
  if (rows.length === 0) return [];

  const getIngredients = db.prepare(
    `SELECT id, ingredient_name, quantity, unit, is_optional
     FROM recipe_ingredients
     WHERE recipe_id = ?
     ORDER BY sort_order ASC, rowid ASC`
  );

  const getSteps = db.prepare(
    `SELECT id, step_number, instruction
     FROM recipe_steps
     WHERE recipe_id = ?
     ORDER BY step_number ASC`
  );

  const favIds = new Set<string>();
  if (currentUserId) {
    const favRows = db
      .prepare('SELECT recipe_id FROM favorite_recipes WHERE user_id = ?')
      .all(currentUserId) as Array<{ recipe_id: string }>;
    for (const f of favRows) favIds.add(f.recipe_id);
  }

  return rows.map((row) => {
    const ingRows = getIngredients.all(row.id) as Array<{
      id: string;
      ingredient_name: string;
      quantity: number;
      unit: string;
      is_optional: number;
    }>;

    const stepRows = getSteps.all(row.id) as Array<{
      id: string;
      step_number: number;
      instruction: string;
    }>;

    return {
      id: row.id,
      userId: row.user_id,
      isPublic: Boolean(row.is_public),
      title: row.title,
      description: row.description,
      imageUrl: row.image_url,
      category: row.category as RecipeCategory,
      difficulty: row.difficulty as RecipeDifficulty,
      prepTime: row.prep_time,
      cookTime: row.cook_time,
      totalTime: row.prep_time + row.cook_time,
      servings: row.servings,
      calories: row.calories,
      sourceUrl: row.source_url,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      ingredients: ingRows.map((i) => ({
        id: i.id,
        ingredientName: i.ingredient_name,
        quantity: i.quantity,
        unit: i.unit,
        isOptional: Boolean(i.is_optional),
      })),
      steps: stepRows.map((s) => ({
        id: s.id,
        stepNumber: s.step_number,
        instruction: s.instruction,
      })),
      isFavorite: favIds.has(row.id),
      isOwner: Boolean(currentUserId && row.user_id === currentUserId),
    };
  });
}

function sanitizeImageUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/src/assets/images/') || trimmed.startsWith('/uploads/') || trimmed.startsWith('editorial:')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed;
    }
  } catch {
    // ignore invalid URL
  }
  return '';
}

function sanitizeSourceUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed;
    }
  } catch {
    return null;
  }
  return null;
}

function validateRecipePayload(body: Record<string, unknown>): {
  error?: string;
  data?: {
    title: string;
    description: string;
    imageUrl: string;
    category: RecipeCategory;
    difficulty: RecipeDifficulty;
    prepTime: number;
    cookTime: number;
    servings: number;
    calories: number | null;
    sourceUrl: string | null;
    ingredients: RecipeIngredient[];
    steps: RecipeStep[];
  };
} {
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  const imageUrl = sanitizeImageUrl(body.imageUrl);
  const category = body.category as RecipeCategory;
  const difficulty = body.difficulty as RecipeDifficulty;
  const prepTime = Number(body.prepTime);
  const cookTime = Number(body.cookTime);
  const servings = Number(body.servings);
  const caloriesRaw =
    body.calories === null || body.calories === undefined || body.calories === ''
      ? null
      : Number(body.calories);
  const sourceUrl = sanitizeSourceUrl(body.sourceUrl);

  if (!title || title.length > 160) {
    return { error: 'Recipe title is required (up to 160 characters).' };
  }
  if (!RECIPE_CATEGORIES.includes(category)) {
    return { error: 'Please select a valid recipe category.' };
  }
  if (!RECIPE_DIFFICULTIES.includes(difficulty)) {
    return { error: 'Please select a valid difficulty level.' };
  }
  if (!Number.isFinite(prepTime) || prepTime < 0 || prepTime > 1440) {
    return { error: 'Preparation time must be 0 minutes or greater.' };
  }
  if (!Number.isFinite(cookTime) || cookTime < 0 || cookTime > 2880) {
    return { error: 'Cooking time must be 0 minutes or greater.' };
  }
  if (!Number.isFinite(servings) || servings < 1 || servings > 100) {
    return { error: 'Servings must be at least 1.' };
  }
  if (caloriesRaw !== null && (!Number.isFinite(caloriesRaw) || caloriesRaw < 0 || caloriesRaw > 20000)) {
    return { error: 'Calories must be a valid non-negative number.' };
  }

  const rawIngredients = Array.isArray(body.ingredients) ? body.ingredients : [];
  const ingredients: RecipeIngredient[] = [];
  for (const item of rawIngredients) {
    if (!item || typeof item !== 'object') continue;
    const ing = item as Record<string, unknown>;
    const ingredientName =
      typeof ing.ingredientName === 'string' ? ing.ingredientName.trim() : '';
    if (!ingredientName) continue;
    const quantity = Number(ing.quantity);
    const unit = typeof ing.unit === 'string' ? ing.unit.trim() : '';
    const isOptional = Boolean(ing.isOptional);
    ingredients.push({
      ingredientName,
      quantity: Number.isFinite(quantity) && quantity >= 0 ? quantity : 1,
      unit,
      isOptional,
    });
  }

  if (ingredients.length === 0) {
    return { error: 'Please add at least one ingredient.' };
  }

  const rawSteps = Array.isArray(body.steps) ? body.steps : [];
  const steps: RecipeStep[] = [];
  for (const item of rawSteps) {
    if (!item || typeof item !== 'object') continue;
    const st = item as Record<string, unknown>;
    const instruction = typeof st.instruction === 'string' ? st.instruction.trim() : '';
    if (!instruction) continue;
    steps.push({
      stepNumber: steps.length + 1,
      instruction,
    });
  }

  if (steps.length === 0) {
    return { error: 'Please add at least one cooking instruction step.' };
  }

  return {
    data: {
      title,
      description,
      imageUrl,
      category,
      difficulty,
      prepTime: Math.round(prepTime),
      cookTime: Math.round(cookTime),
      servings: Math.round(servings),
      calories: caloriesRaw !== null ? Math.round(caloriesRaw) : null,
      sourceUrl,
      ingredients,
      steps,
    },
  };
}

export function registerCoreRoutes(router: Router): void {
  // Public Discover Recipes
  router.get('/api/recipes/discover', attachOptionalUser, (req: AuthRequest, res: Response) => {
    const rows = db
      .prepare('SELECT * FROM recipes WHERE is_public = 1 ORDER BY created_at DESC')
      .all() as unknown as RawRecipeRow[];
    res.json({ recipes: hydrateRecipes(rows, req.user?.id) });
  });

  // Personal Recipes (My Recipes)
  router.get('/api/recipes/mine', requireAuth, (req: AuthRequest, res: Response) => {
    const rows = db
      .prepare('SELECT * FROM recipes WHERE user_id = ? ORDER BY created_at DESC')
      .all(req.user!.id) as unknown as RawRecipeRow[];
    res.json({ recipes: hydrateRecipes(rows, req.user!.id) });
  });

  // Single Recipe Details (RLS enforced: public OR owner)
  router.get('/api/recipes/:id', attachOptionalUser, (req: AuthRequest, res: Response) => {
    const row = db
      .prepare('SELECT * FROM recipes WHERE id = ?')
      .get(req.params.id) as RawRecipeRow | undefined;

    if (!row) {
      res.status(404).json({ error: 'Recipe not found.' });
      return;
    }

    if (!row.is_public && (!req.user || row.user_id !== req.user.id)) {
      res.status(403).json({ error: 'You do not have permission to view this recipe.' });
      return;
    }

    const [recipe] = hydrateRecipes([row], req.user?.id);
    res.json({ recipe });
  });

  // Create Recipe
  router.post('/api/recipes', requireAuth, (req: AuthRequest, res: Response) => {
    const validated = validateRecipePayload((req.body ?? {}) as Record<string, unknown>);
    if (validated.error || !validated.data) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const d = validated.data;
    const recipeId = crypto.randomUUID();
    const now = new Date().toISOString();

    db.exec('BEGIN');
    try {
      db.prepare(
        `INSERT INTO recipes (
          id, user_id, is_public, title, description, image_url,
          category, difficulty, prep_time, cook_time, servings, calories,
          source_url, created_at, updated_at
        ) VALUES (?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        recipeId,
        req.user!.id,
        d.title,
        d.description,
        d.imageUrl,
        d.category,
        d.difficulty,
        d.prepTime,
        d.cookTime,
        d.servings,
        d.calories,
        d.sourceUrl,
        now,
        now
      );

      const insertIng = db.prepare(
        `INSERT INTO recipe_ingredients (
          id, recipe_id, ingredient_name, quantity, unit, is_optional, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      );
      d.ingredients.forEach((ing, idx) => {
        insertIng.run(
          crypto.randomUUID(),
          recipeId,
          ing.ingredientName,
          ing.quantity,
          ing.unit,
          ing.isOptional ? 1 : 0,
          idx
        );
      });

      const insertStep = db.prepare(
        `INSERT INTO recipe_steps (id, recipe_id, step_number, instruction)
         VALUES (?, ?, ?, ?)`
      );
      d.steps.forEach((st, idx) => {
        insertStep.run(crypto.randomUUID(), recipeId, idx + 1, st.instruction);
      });

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      console.error('Create recipe failed:', err);
      res.status(500).json({ error: 'Unable to save recipe.' });
      return;
    }

    const created = db
      .prepare('SELECT * FROM recipes WHERE id = ?')
      .get(recipeId) as unknown as RawRecipeRow;
    res.status(201).json({ recipe: hydrateRecipes([created], req.user!.id)[0] });
  });

  // Update Recipe (owner only)
  router.put('/api/recipes/:id', requireAuth, (req: AuthRequest, res: Response) => {
    const existing = db
      .prepare('SELECT * FROM recipes WHERE id = ?')
      .get(req.params.id) as RawRecipeRow | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Recipe not found.' });
      return;
    }
    if (existing.user_id !== req.user!.id) {
      res.status(403).json({ error: 'You can only edit your own recipes.' });
      return;
    }

    const validated = validateRecipePayload((req.body ?? {}) as Record<string, unknown>);
    if (validated.error || !validated.data) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const d = validated.data;
    const now = new Date().toISOString();

    db.exec('BEGIN');
    try {
      db.prepare(
        `UPDATE recipes
         SET title = ?, description = ?, image_url = ?, category = ?,
             difficulty = ?, prep_time = ?, cook_time = ?, servings = ?,
             calories = ?, source_url = ?, updated_at = ?
         WHERE id = ? AND user_id = ?`
      ).run(
        d.title,
        d.description,
        d.imageUrl,
        d.category,
        d.difficulty,
        d.prepTime,
        d.cookTime,
        d.servings,
        d.calories,
        d.sourceUrl,
        now,
        req.params.id,
        req.user!.id
      );

      db.prepare('DELETE FROM recipe_ingredients WHERE recipe_id = ?').run(req.params.id);
      db.prepare('DELETE FROM recipe_steps WHERE recipe_id = ?').run(req.params.id);

      const insertIng = db.prepare(
        `INSERT INTO recipe_ingredients (
          id, recipe_id, ingredient_name, quantity, unit, is_optional, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      );
      d.ingredients.forEach((ing, idx) => {
        insertIng.run(
          crypto.randomUUID(),
          req.params.id,
          ing.ingredientName,
          ing.quantity,
          ing.unit,
          ing.isOptional ? 1 : 0,
          idx
        );
      });

      const insertStep = db.prepare(
        `INSERT INTO recipe_steps (id, recipe_id, step_number, instruction)
         VALUES (?, ?, ?, ?)`
      );
      d.steps.forEach((st, idx) => {
        insertStep.run(crypto.randomUUID(), req.params.id, idx + 1, st.instruction);
      });

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      console.error('Update recipe failed:', err);
      res.status(500).json({ error: 'Unable to update recipe.' });
      return;
    }

    const updated = db
      .prepare('SELECT * FROM recipes WHERE id = ?')
      .get(req.params.id) as unknown as RawRecipeRow;
    res.json({ recipe: hydrateRecipes([updated], req.user!.id)[0] });
  });

  // Delete Recipe (owner only)
  router.delete('/api/recipes/:id', requireAuth, (req: AuthRequest, res: Response) => {
    const existing = db
      .prepare('SELECT user_id FROM recipes WHERE id = ?')
      .get(req.params.id) as { user_id: string | null } | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Recipe not found.' });
      return;
    }
    if (existing.user_id !== req.user!.id) {
      res.status(403).json({ error: 'You can only delete your own recipes.' });
      return;
    }

    db.prepare('DELETE FROM recipes WHERE id = ? AND user_id = ?').run(
      req.params.id,
      req.user!.id
    );
    res.json({ ok: true });
  });

  // Save/Clone a Discover recipe into user's personal My Recipes cookbook
  router.post('/api/recipes/:id/clone', requireAuth, (req: AuthRequest, res: Response) => {
    const sourceRow = db
      .prepare('SELECT * FROM recipes WHERE id = ?')
      .get(req.params.id) as RawRecipeRow | undefined;

    if (!sourceRow || (!sourceRow.is_public && sourceRow.user_id !== req.user!.id)) {
      res.status(404).json({ error: 'Recipe not found.' });
      return;
    }

    const [source] = hydrateRecipes([sourceRow], req.user!.id);
    const newId = crypto.randomUUID();
    const now = new Date().toISOString();

    db.exec('BEGIN');
    try {
      db.prepare(
        `INSERT INTO recipes (
          id, user_id, is_public, title, description, image_url,
          category, difficulty, prep_time, cook_time, servings, calories,
          source_url, created_at, updated_at
        ) VALUES (?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        newId,
        req.user!.id,
        source.title,
        source.description,
        source.imageUrl,
        source.category,
        source.difficulty,
        source.prepTime,
        source.cookTime,
        source.servings,
        source.calories,
        source.sourceUrl,
        now,
        now
      );

      const insertIng = db.prepare(
        `INSERT INTO recipe_ingredients (
          id, recipe_id, ingredient_name, quantity, unit, is_optional, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      );
      source.ingredients.forEach((ing, idx) => {
        insertIng.run(
          crypto.randomUUID(),
          newId,
          ing.ingredientName,
          ing.quantity,
          ing.unit,
          ing.isOptional ? 1 : 0,
          idx
        );
      });

      const insertStep = db.prepare(
        `INSERT INTO recipe_steps (id, recipe_id, step_number, instruction)
         VALUES (?, ?, ?, ?)`
      );
      source.steps.forEach((st, idx) => {
        insertStep.run(crypto.randomUUID(), newId, idx + 1, st.instruction);
      });

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      console.error('Clone recipe failed:', err);
      res.status(500).json({ error: 'Unable to save recipe to your cookbook.' });
      return;
    }

    const saved = db.prepare('SELECT * FROM recipes WHERE id = ?').get(newId) as unknown as RawRecipeRow;
    res.status(201).json({ recipe: hydrateRecipes([saved], req.user!.id)[0] });
  });

  // Favorites
  router.get('/api/favorites', requireAuth, (req: AuthRequest, res: Response) => {
    const rows = db
      .prepare(
        `SELECT r.*
         FROM recipes r
         JOIN favorite_recipes f ON f.recipe_id = r.id
         WHERE f.user_id = ?
           AND (r.is_public = 1 OR r.user_id = ?)
         ORDER BY f.created_at DESC`
      )
      .all(req.user!.id, req.user!.id) as unknown as RawRecipeRow[];

    res.json({ recipes: hydrateRecipes(rows, req.user!.id) });
  });

  router.post('/api/favorites/:recipeId', requireAuth, (req: AuthRequest, res: Response) => {
    const recipe = db
      .prepare('SELECT id, user_id, is_public FROM recipes WHERE id = ?')
      .get(req.params.recipeId) as
      | { id: string; user_id: string | null; is_public: number }
      | undefined;

    if (!recipe || (!recipe.is_public && recipe.user_id !== req.user!.id)) {
      res.status(404).json({ error: 'Recipe not found.' });
      return;
    }

    db.prepare(
      `INSERT INTO favorite_recipes (id, user_id, recipe_id, created_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(user_id, recipe_id) DO NOTHING`
    ).run(crypto.randomUUID(), req.user!.id, req.params.recipeId, new Date().toISOString());

    res.status(201).json({ ok: true });
  });

  router.delete('/api/favorites/:recipeId', requireAuth, (req: AuthRequest, res: Response) => {
    db.prepare(
      'DELETE FROM favorite_recipes WHERE user_id = ? AND recipe_id = ?'
    ).run(req.user!.id, req.params.recipeId);

    res.json({ ok: true });
  });

  // Kitchen Inventory
  router.get('/api/inventory', requireAuth, (req: AuthRequest, res: Response) => {
    const rows = db
      .prepare(
        `SELECT id, user_id, ingredient_name, quantity, unit, category, created_at, updated_at
         FROM kitchen_inventory
         WHERE user_id = ?
         ORDER BY category ASC, ingredient_name ASC`
      )
      .all(req.user!.id) as Array<{
      id: string;
      user_id: string;
      ingredient_name: string;
      quantity: number;
      unit: string;
      category: string;
      created_at: string;
      updated_at: string;
    }>;

    const items: KitchenInventoryItem[] = rows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      ingredientName: r.ingredient_name,
      quantity: r.quantity,
      unit: r.unit,
      category: r.category as InventoryCategory,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));

    res.json({ items });
  });

  router.post('/api/inventory', requireAuth, (req: AuthRequest, res: Response) => {
    const ingredientName =
      typeof req.body?.ingredientName === 'string' ? req.body.ingredientName.trim() : '';
    const quantity = Number(req.body?.quantity);
    const unit = typeof req.body?.unit === 'string' ? req.body.unit.trim() : '';
    const category = req.body?.category as InventoryCategory;

    if (!ingredientName || ingredientName.length > 100) {
      res.status(400).json({ error: 'Ingredient name is required (up to 100 characters).' });
      return;
    }
    if (!Number.isFinite(quantity) || quantity <= 0) {
      res.status(400).json({ error: 'Quantity must be greater than zero.' });
      return;
    }
    if (!INVENTORY_CATEGORIES.includes(category)) {
      res.status(400).json({ error: 'Please select a valid ingredient category.' });
      return;
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO kitchen_inventory (
        id, user_id, ingredient_name, quantity, unit, category, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, req.user!.id, ingredientName, quantity, unit, category, now, now);

    res.status(201).json({
      item: {
        id,
        userId: req.user!.id,
        ingredientName,
        quantity,
        unit,
        category,
        createdAt: now,
        updatedAt: now,
      },
    });
  });

  router.post('/api/inventory/starter', requireAuth, (req: AuthRequest, res: Response) => {
    const starterItems: Array<{
      ingredientName: string;
      quantity: number;
      unit: string;
      category: InventoryCategory;
    }> = [
      { ingredientName: 'Eggs', quantity: 6, unit: 'pieces', category: 'Dairy' },
      { ingredientName: 'Flour', quantity: 4, unit: 'cups', category: 'Baking Ingredients' },
      { ingredientName: 'Milk', quantity: 1000, unit: 'ml', category: 'Dairy' },
      { ingredientName: 'Sugar', quantity: 500, unit: 'g', category: 'Baking Ingredients' },
      { ingredientName: 'Butter', quantity: 200, unit: 'g', category: 'Dairy' },
      { ingredientName: 'Olive Oil', quantity: 250, unit: 'ml', category: 'Condiments' },
      { ingredientName: 'Garlic', quantity: 8, unit: 'cloves', category: 'Vegetables' },
      { ingredientName: 'Salt', quantity: 100, unit: 'g', category: 'Spices' },
      { ingredientName: 'Black Pepper', quantity: 50, unit: 'g', category: 'Spices' },
      { ingredientName: 'Baking Powder', quantity: 30, unit: 'g', category: 'Baking Ingredients' },
    ];

    const existing = db
      .prepare('SELECT LOWER(ingredient_name) AS name FROM kitchen_inventory WHERE user_id = ?')
      .all(req.user!.id) as Array<{ name: string }>;
    const existingSet = new Set(existing.map((e) => e.name));

    const insert = db.prepare(
      `INSERT INTO kitchen_inventory (
        id, user_id, ingredient_name, quantity, unit, category, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const now = new Date().toISOString();

    for (const s of starterItems) {
      if (existingSet.has(s.ingredientName.toLowerCase())) continue;
      insert.run(
        crypto.randomUUID(),
        req.user!.id,
        s.ingredientName,
        s.quantity,
        s.unit,
        s.category,
        now,
        now
      );
    }

    const rows = db
      .prepare(
        `SELECT id, user_id, ingredient_name, quantity, unit, category, created_at, updated_at
         FROM kitchen_inventory
         WHERE user_id = ?
         ORDER BY category ASC, ingredient_name ASC`
      )
      .all(req.user!.id) as Array<{
      id: string;
      user_id: string;
      ingredient_name: string;
      quantity: number;
      unit: string;
      category: string;
      created_at: string;
      updated_at: string;
    }>;

    res.status(201).json({
      items: rows.map((r) => ({
        id: r.id,
        userId: r.user_id,
        ingredientName: r.ingredient_name,
        quantity: r.quantity,
        unit: r.unit,
        category: r.category as InventoryCategory,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      })),
    });
  });

  router.put('/api/inventory/:id', requireAuth, (req: AuthRequest, res: Response) => {
    const existing = db
      .prepare('SELECT user_id, created_at FROM kitchen_inventory WHERE id = ?')
      .get(req.params.id) as { user_id: string; created_at: string } | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Ingredient not found.' });
      return;
    }
    if (existing.user_id !== req.user!.id) {
      res.status(403).json({ error: 'You can only update your own inventory.' });
      return;
    }

    const ingredientName =
      typeof req.body?.ingredientName === 'string' ? req.body.ingredientName.trim() : '';
    const quantity = Number(req.body?.quantity);
    const unit = typeof req.body?.unit === 'string' ? req.body.unit.trim() : '';
    const category = req.body?.category as InventoryCategory;

    if (!ingredientName || ingredientName.length > 100) {
      res.status(400).json({ error: 'Ingredient name is required (up to 100 characters).' });
      return;
    }
    if (!Number.isFinite(quantity) || quantity <= 0) {
      res.status(400).json({ error: 'Quantity must be greater than zero.' });
      return;
    }
    if (!INVENTORY_CATEGORIES.includes(category)) {
      res.status(400).json({ error: 'Please select a valid ingredient category.' });
      return;
    }

    const now = new Date().toISOString();
    db.prepare(
      `UPDATE kitchen_inventory
       SET ingredient_name = ?, quantity = ?, unit = ?, category = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`
    ).run(ingredientName, quantity, unit, category, now, req.params.id, req.user!.id);

    res.json({
      item: {
        id: req.params.id,
        userId: req.user!.id,
        ingredientName,
        quantity,
        unit,
        category,
        createdAt: existing.created_at,
        updatedAt: now,
      },
    });
  });

  router.delete('/api/inventory/:id', requireAuth, (req: AuthRequest, res: Response) => {
    const existing = db
      .prepare('SELECT user_id FROM kitchen_inventory WHERE id = ?')
      .get(req.params.id) as { user_id: string } | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Ingredient not found.' });
      return;
    }
    if (existing.user_id !== req.user!.id) {
      res.status(403).json({ error: 'You can only remove your own ingredients.' });
      return;
    }

    db.prepare('DELETE FROM kitchen_inventory WHERE id = ? AND user_id = ?').run(
      req.params.id,
      req.user!.id
    );
    res.json({ ok: true });
  });

  // Dashboard Statistics
  router.get('/api/dashboard', requireAuth, (req: AuthRequest, res: Response) => {
    const userId = req.user!.id;

    const totalSaved = (
      db
        .prepare('SELECT COUNT(*) AS count FROM recipes WHERE user_id = ?')
        .get(userId) as { count: number }
    ).count;

    const totalCustom = (
      db
        .prepare(
          'SELECT COUNT(*) AS count FROM recipes WHERE user_id = ? AND source_url IS NULL'
        )
        .get(userId) as { count: number }
    ).count;

    const totalFavorites = (
      db
        .prepare(
          `SELECT COUNT(*) AS count
           FROM favorite_recipes f
           JOIN recipes r ON r.id = f.recipe_id
           WHERE f.user_id = ? AND (r.is_public = 1 OR r.user_id = ?)`
        )
        .get(userId, userId) as { count: number }
    ).count;

    const totalInventory = (
      db
        .prepare('SELECT COUNT(*) AS count FROM kitchen_inventory WHERE user_id = ?')
        .get(userId) as { count: number }
    ).count;

    const recentRows = db
      .prepare(
        'SELECT * FROM recipes WHERE user_id = ? ORDER BY created_at DESC LIMIT 4'
      )
      .all(userId) as unknown as RawRecipeRow[];

    res.json({
      stats: {
        totalSavedRecipes: totalSaved,
        totalFavoriteRecipes: totalFavorites,
        totalKitchenIngredients: totalInventory,
        totalCustomRecipes: totalCustom,
      },
      recentRecipes: hydrateRecipes(recentRows, userId),
    });
  });

  // Recipe Image Upload (authenticated)
  router.post('/api/uploads', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
      const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(
        dataUrl
      );
      if (!match) {
        res.status(400).json({ error: 'Please upload a valid JPEG, PNG, or WebP image.' });
        return;
      }

      const mimeType = match[1].toLowerCase();
      const ext = ALLOWED_IMAGE_MIMES[mimeType];
      if (!ext) {
        res.status(400).json({ error: 'Unsupported image format.' });
        return;
      }

      const buffer = Buffer.from(match[2], 'base64');
      if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
        res.status(400).json({ error: 'Image size must be 5 MB or smaller.' });
        return;
      }

      const filename = `${crypto.randomUUID()}${ext}`;
      const targetPath = path.resolve(UPLOADS_DIR, filename);
      if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid upload destination.' });
        return;
      }

      fs.writeFileSync(targetPath, buffer);
      res.status(201).json({ url: `/uploads/${filename}` });
    } catch (err) {
      console.error('Upload error:', err);
      res.status(500).json({ error: 'Failed to save uploaded image.' });
    }
  });

  // Safe Uploaded Image Serving
  router.get('/uploads/:filename', (req: Request, res: Response) => {
    const filename = String(req.params.filename || '');
    if (!/^[a-f0-9-]+\.(jpg|png|webp)$/i.test(filename)) {
      res.status(404).end();
      return;
    }

    const resolved = path.resolve(UPLOADS_DIR, filename);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).end();
      return;
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(resolved);
  });
}
