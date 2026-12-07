import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'recipedia.db');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA foreign_keys = ON;
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS profiles (
    id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS recipes (
    id TEXT PRIMARY KEY,
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    is_public INTEGER NOT NULL DEFAULT 0,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    image_url TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL,
    difficulty TEXT NOT NULL,
    prep_time INTEGER NOT NULL DEFAULT 0,
    cook_time INTEGER NOT NULL DEFAULT 0,
    servings INTEGER NOT NULL DEFAULT 2,
    calories INTEGER,
    source_url TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS recipe_ingredients (
    id TEXT PRIMARY KEY,
    recipe_id TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
    ingredient_name TEXT NOT NULL,
    quantity REAL NOT NULL DEFAULT 1,
    unit TEXT NOT NULL DEFAULT '',
    is_optional INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS recipe_steps (
    id TEXT PRIMARY KEY,
    recipe_id TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
    step_number INTEGER NOT NULL,
    instruction TEXT NOT NULL,
    UNIQUE(recipe_id, step_number)
  );

  CREATE TABLE IF NOT EXISTS kitchen_inventory (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    ingredient_name TEXT NOT NULL,
    quantity REAL NOT NULL DEFAULT 1,
    unit TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS favorite_recipes (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    recipe_id TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    UNIQUE(user_id, recipe_id)
  );

  CREATE INDEX IF NOT EXISTS idx_recipes_user_id ON recipes(user_id);
  CREATE INDEX IF NOT EXISTS idx_recipes_public ON recipes(is_public);
  CREATE INDEX IF NOT EXISTS idx_recipes_category ON recipes(category);
  CREATE INDEX IF NOT EXISTS idx_recipe_ingredients_recipe_id ON recipe_ingredients(recipe_id);
  CREATE INDEX IF NOT EXISTS idx_recipe_steps_recipe_id ON recipe_steps(recipe_id);
  CREATE INDEX IF NOT EXISTS idx_kitchen_inventory_user_id ON kitchen_inventory(user_id);
  CREATE INDEX IF NOT EXISTS idx_favorite_recipes_user_id ON favorite_recipes(user_id);
  CREATE INDEX IF NOT EXISTS idx_sessions_token_hash ON sessions(token_hash);
`);

interface SeedRecipe {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  category: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  prepTime: number;
  cookTime: number;
  servings: number;
  calories: number;
  ingredients: Array<{ name: string; quantity: number; unit: string; isOptional?: boolean }>;
  steps: string[];
}

const PUBLIC_DISCOVER_RECIPES: SeedRecipe[] = [
  {
    id: 'pub-blistered-tomato-pappardelle',
    title: 'Blistered Cherry Tomato & Basil Pappardelle',
    description:
      'Silky ribbons of fresh egg pappardelle tossed in sweet, jammy blistered cherry tomatoes, fragrant garlic olive oil, torn sweet basil, and aged Parmigiano-Reggiano.',
    imageUrl: '/src/assets/images/hero_culinary_table_1796636461180.jpg',
    category: 'Main Courses',
    difficulty: 'Easy',
    prepTime: 10,
    cookTime: 20,
    servings: 4,
    calories: 520,
    ingredients: [
      { name: 'pappardelle pasta', quantity: 400, unit: 'g' },
      { name: 'cherry tomatoes', quantity: 500, unit: 'g' },
      { name: 'olive oil', quantity: 3, unit: 'tbsp' },
      { name: 'garlic', quantity: 3, unit: 'cloves' },
      { name: 'parmesan cheese', quantity: 60, unit: 'g' },
      { name: 'fresh basil', quantity: 1, unit: 'bunch', isOptional: true },
      { name: 'salt', quantity: 1, unit: 'tsp' },
    ],
    steps: [
      'Bring a large pot of salted water to a rolling boil over high heat.',
      'Warm the olive oil in a wide skillet over medium-high heat. Add whole cherry tomatoes and cook undisturbed for 4 minutes until their skins begin to blister and burst.',
      'Lower the heat to medium, add thinly sliced garlic and a pinch of salt, and press half the tomatoes gently with the back of a wooden spoon to release their juices.',
      'Cook the pappardelle in the boiling water until al dente, reserving half a cup of starchy pasta water before draining.',
      'Transfer the pasta directly into the tomato skillet with a splash of pasta water and grated parmesan cheese, tossing vigorously for 1 minute until glossy.',
      'Finish off the heat with torn fresh basil leaves and extra shaved parmesan before serving warm.',
    ],
  },
  {
    id: 'pub-spiced-skillet-shakshuka',
    title: 'Spiced Skillet Shakshuka with Feta',
    description:
      'Farm eggs gently poached in a smoky cumin and paprika tomato-pepper ragout, topped with creamy crumbled feta and fresh cilantro alongside charred sourdough.',
    imageUrl: '/src/assets/images/recipe_shakshuka_skillet_1796636461913.jpg',
    category: 'Breakfast',
    difficulty: 'Easy',
    prepTime: 10,
    cookTime: 22,
    servings: 4,
    calories: 340,
    ingredients: [
      { name: 'eggs', quantity: 4, unit: 'pieces' },
      { name: 'tomatoes', quantity: 600, unit: 'g' },
      { name: 'red bell pepper', quantity: 1, unit: 'pieces' },
      { name: 'yellow onion', quantity: 1, unit: 'pieces' },
      { name: 'garlic', quantity: 2, unit: 'cloves' },
      { name: 'olive oil', quantity: 2, unit: 'tbsp' },
      { name: 'ground cumin', quantity: 1, unit: 'tsp' },
      { name: 'smoked paprika', quantity: 1, unit: 'tsp' },
      { name: 'feta cheese', quantity: 75, unit: 'g', isOptional: true },
    ],
    steps: [
      'Heat olive oil in a heavy cast-iron skillet over medium heat. Saute diced yellow onion and red bell pepper for 6 minutes until softened.',
      'Stir in minced garlic, ground cumin, and smoked paprika, cooking 1 minute until deeply fragrant.',
      'Add crushed or chopped tomatoes, season with salt, and simmer gently for 10 minutes until thickened into a rich ragout.',
      'Use a spoon to create four shallow wells in the sauce and crack one egg into each well.',
      'Cover the skillet and simmer on low heat for 5 to 7 minutes until the whites are set and the yolks remain velvety.',
      'Scatter crumbled feta cheese over the skillet and serve immediately with crusty toasted bread.',
    ],
  },
  {
    id: 'pub-herb-roast-chicken',
    title: 'Thyme & Charred Lemon Roast Chicken Thighs',
    description:
      'Crisp-skinned bone-in chicken thighs roasted with caramelized shallots, whole garlic heads, and charred lemon halves in fragrant olive oil.',
    imageUrl: '/src/assets/images/recipe_herb_roast_chicken_1796636462319.jpg',
    category: 'Dinner',
    difficulty: 'Medium',
    prepTime: 15,
    cookTime: 40,
    servings: 4,
    calories: 485,
    ingredients: [
      { name: 'chicken thighs', quantity: 800, unit: 'g' },
      { name: 'shallots', quantity: 4, unit: 'pieces' },
      { name: 'lemon', quantity: 1, unit: 'pieces' },
      { name: 'garlic', quantity: 4, unit: 'cloves' },
      { name: 'olive oil', quantity: 2, unit: 'tbsp' },
      { name: 'fresh thyme', quantity: 1, unit: 'bunch', isOptional: true },
      { name: 'salt', quantity: 1, unit: 'tsp' },
      { name: 'black pepper', quantity: 1, unit: 'tsp' },
    ],
    steps: [
      'Preheat the oven to 210°C (410°F) and pat the chicken thighs completely dry with paper towels.',
      'Arrange chicken thighs skin-side up in a ceramic baking dish alongside halved shallots, smashed garlic cloves, and halved lemons.',
      'Drizzle with olive oil and season generously with salt, black pepper, and fresh thyme sprigs.',
      'Roast uncovered for 38 to 42 minutes until the chicken skin is deeply golden and crisp and the shallots are tender.',
      'Squeeze the roasted, caramelized lemon juice over the pan juices and rest for 5 minutes before serving.',
    ],
  },
  {
    id: 'pub-matcha-mille-crepe',
    title: 'Ceremonial Matcha Mille Crêpe Cake',
    description:
      'Twenty whisper-thin vanilla crêpes layered with whipped mascarpone matcha cream, finished with vibrant ceremonial matcha and fresh raspberries.',
    imageUrl: '/src/assets/images/recipe_matcha_crepe_cake_1796636462186.jpg',
    category: 'Desserts',
    difficulty: 'Hard',
    prepTime: 45,
    cookTime: 30,
    servings: 8,
    calories: 390,
    ingredients: [
      { name: 'flour', quantity: 2, unit: 'cups' },
      { name: 'eggs', quantity: 4, unit: 'pieces' },
      { name: 'milk', quantity: 500, unit: 'ml' },
      { name: 'sugar', quantity: 100, unit: 'g' },
      { name: 'butter', quantity: 3, unit: 'tbsp' },
      { name: 'heavy cream', quantity: 400, unit: 'ml' },
      { name: 'matcha powder', quantity: 2, unit: 'tbsp' },
      { name: 'raspberries', quantity: 120, unit: 'g', isOptional: true },
    ],
    steps: [
      'Whisk eggs and sugar until smooth, then alternate adding sifted flour, melted butter, and milk to form a lump-free crêpe batter. Chill for 30 minutes.',
      'Cook thin, even crêpes in a lightly buttered 20cm nonstick skillet for about 45 seconds per side, stacking them between parchment to cool.',
      'Whip cold heavy cream with sifted matcha powder and 2 tablespoons of sugar to medium-stiff peaks.',
      'Spread a thin, even layer of matcha cream between each cooled crêpe, building a tall, level cake.',
      'Chill the assembled cake for at least 2 hours so the layers set cleanly, then dust the top with extra matcha powder and top with raspberries.',
    ],
  },
  {
    id: 'pub-citrus-salmon-farro',
    title: 'Crispy-Skin Salmon & Blood Orange Farro Bowl',
    description:
      'Pan-seared salmon with shattering crisp skin over warm herbed farro, shaved fennel, ruby citrus segments, and creamy sliced avocado.',
    imageUrl: '/src/assets/images/recipe_citrus_salmon_bowl_1796636462356.jpg',
    category: 'Lunch',
    difficulty: 'Medium',
    prepTime: 15,
    cookTime: 20,
    servings: 2,
    calories: 560,
    ingredients: [
      { name: 'salmon fillet', quantity: 300, unit: 'g' },
      { name: 'farro', quantity: 1, unit: 'cups' },
      { name: 'orange', quantity: 1, unit: 'pieces' },
      { name: 'avocado', quantity: 1, unit: 'pieces' },
      { name: 'olive oil', quantity: 2, unit: 'tbsp' },
      { name: 'fennel', quantity: 1, unit: 'pieces', isOptional: true },
      { name: 'salt', quantity: 1, unit: 'tsp' },
    ],
    steps: [
      'Simmer farro in lightly salted water for 18 minutes until tender yet chewy, then drain and toss with 1 tablespoon olive oil.',
      'Pat salmon fillets dry and season generously with salt.',
      'Sear salmon skin-side down in a hot skillet with olive oil for 4 to 5 minutes until crisp, then flip and cook 2 minutes more.',
      'Segment the orange over a bowl to catch its citrus juice, and thinly slice the fennel and avocado.',
      'Mound warm farro into stoneware bowls, arrange the citrus, fennel, and avocado, and crown with crispy salmon.',
    ],
  },
  {
    id: 'pub-sourdough-buttermilk-pancakes',
    title: 'Cultured Butter Sourdough Pancakes',
    description:
      'Fluffy, golden griddle pancakes with a subtle tangy depth, stacked high with cultured butter, macerated blackberries, and warm maple syrup.',
    imageUrl: '/src/assets/images/recipe_sourdough_pancakes_1796636463262.jpg',
    category: 'Breakfast',
    difficulty: 'Easy',
    prepTime: 10,
    cookTime: 15,
    servings: 4,
    calories: 410,
    ingredients: [
      { name: 'flour', quantity: 2, unit: 'cups' },
      { name: 'eggs', quantity: 2, unit: 'pieces' },
      { name: 'milk', quantity: 300, unit: 'ml' },
      { name: 'sugar', quantity: 2, unit: 'tbsp' },
      { name: 'butter', quantity: 3, unit: 'tbsp' },
      { name: 'baking powder', quantity: 2, unit: 'tsp' },
      { name: 'blackberries', quantity: 150, unit: 'g', isOptional: true },
    ],
    steps: [
      'Whisk together flour, sugar, baking powder, and a pinch of salt in a mixing bowl.',
      'In a separate pitcher, whisk eggs, milk, and melted cooled butter until combined.',
      'Fold the wet mixture gently into the dry ingredients until just incorporated; small lumps are ideal.',
      'Heat a lightly buttered griddle over medium heat and ladle 1/3 cup batter per pancake.',
      'Cook until bubbles form across the surface and edges look matte, then flip and cook 2 minutes until golden.',
      'Serve stacked warm with cultured butter, fresh blackberries, and maple syrup.',
    ],
  },
  {
    id: 'pub-classic-french-omelette',
    title: 'Soft Herb French Omelette',
    description:
      'Tender, custardy folded omelette cooked gently in browned butter and finished with flaky salt—ready in under ten minutes with pantry staples.',
    imageUrl: 'editorial:omelette',
    category: 'Breakfast',
    difficulty: 'Easy',
    prepTime: 5,
    cookTime: 4,
    servings: 1,
    calories: 290,
    ingredients: [
      { name: 'eggs', quantity: 3, unit: 'pieces' },
      { name: 'butter', quantity: 1, unit: 'tbsp' },
      { name: 'milk', quantity: 1, unit: 'tbsp', isOptional: true },
      { name: 'salt', quantity: 1, unit: 'pinch' },
      { name: 'black pepper', quantity: 1, unit: 'pinch', isOptional: true },
    ],
    steps: [
      'Crack eggs into a bowl with a pinch of salt and whisk vigorously with a fork until completely uniform.',
      'Melt butter in an 8-inch nonstick skillet over medium-low heat until foaming subsides.',
      'Pour in the eggs and stir continuously with a silicone spatula while shaking the pan until small soft curds form.',
      'Stop stirring, let the bottom set for 15 seconds, then tilt the pan and roll the omelette neatly onto a warm plate.',
    ],
  },
  {
    id: 'pub-whipped-ricotta-crostini',
    title: 'Garlic & Olive Oil Whipped Ricotta Crostini',
    description:
      'Crisp grilled sourdough slices rubbed with raw garlic and topped with lemon-kissed whipped ricotta, cracked black pepper, and olive oil.',
    imageUrl: 'editorial:crostini',
    category: 'Appetizers',
    difficulty: 'Easy',
    prepTime: 10,
    cookTime: 5,
    servings: 4,
    calories: 230,
    ingredients: [
      { name: 'ricotta cheese', quantity: 250, unit: 'g' },
      { name: 'garlic', quantity: 1, unit: 'cloves' },
      { name: 'olive oil', quantity: 2, unit: 'tbsp' },
      { name: 'lemon', quantity: 1, unit: 'pieces' },
      { name: 'sourdough bread', quantity: 8, unit: 'slices' },
      { name: 'black pepper', quantity: 1, unit: 'pinch' },
    ],
    steps: [
      'Toast sliced sourdough bread until golden and crisp around the edges, then lightly rub the warm surface with a halved garlic clove.',
      'Whisk ricotta cheese with 1 tablespoon olive oil, grated lemon zest, and a pinch of salt until airy.',
      'Spoon whipped ricotta generously onto each toast and finish with cracked black pepper and a drizzle of olive oil.',
    ],
  },
  {
    id: 'pub-spiced-honey-chai',
    title: 'Cardamom & Cinnamon Milk Chai',
    description:
      'Warming stovetop spiced black tea simmered gently in whole milk with crushed cardamom pods, cinnamon, and natural sweetness.',
    imageUrl: 'editorial:chai',
    category: 'Beverages',
    difficulty: 'Easy',
    prepTime: 3,
    cookTime: 8,
    servings: 2,
    calories: 140,
    ingredients: [
      { name: 'milk', quantity: 400, unit: 'ml' },
      { name: 'sugar', quantity: 2, unit: 'tsp' },
      { name: 'black tea', quantity: 2, unit: 'tsp' },
      { name: 'cinnamon', quantity: 1, unit: 'pinch', isOptional: true },
    ],
    steps: [
      'Warm milk and 100 ml water in a small saucepan until steaming around the edges.',
      'Add black tea leaves, sugar, and optional cinnamon, simmering gently for 4 minutes.',
      'Strain into warmed mugs and serve immediately.',
    ],
  },
];

export function seedPublicDiscoverRecipes(): void {
  const checkStmt = db.prepare('SELECT id FROM recipes WHERE id = ?');
  const insertRecipe = db.prepare(`
    INSERT INTO recipes (
      id, user_id, is_public, title, description, image_url,
      category, difficulty, prep_time, cook_time, servings, calories,
      source_url, created_at, updated_at
    ) VALUES (?, NULL, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)
  `);
  const insertIngredient = db.prepare(`
    INSERT INTO recipe_ingredients (
      id, recipe_id, ingredient_name, quantity, unit, is_optional, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const insertStep = db.prepare(`
    INSERT INTO recipe_steps (
      id, recipe_id, step_number, instruction
    ) VALUES (?, ?, ?, ?)
  `);

  const now = new Date().toISOString();

  for (const r of PUBLIC_DISCOVER_RECIPES) {
    const existing = checkStmt.get(r.id);
    if (existing) continue;

    insertRecipe.run(
      r.id,
      r.title,
      r.description,
      r.imageUrl,
      r.category,
      r.difficulty,
      r.prepTime,
      r.cookTime,
      r.servings,
      r.calories,
      now,
      now
    );

    r.ingredients.forEach((ing, idx) => {
      insertIngredient.run(
        crypto.randomUUID(),
        r.id,
        ing.name,
        ing.quantity,
        ing.unit,
        ing.isOptional ? 1 : 0,
        idx
      );
    });

    r.steps.forEach((stepText, idx) => {
      insertStep.run(crypto.randomUUID(), r.id, idx + 1, stepText);
    });
  }
}

seedPublicDiscoverRecipes();
