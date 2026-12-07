-- Recipedia Supabase PostgreSQL Schema, RLS Policies, Storage Bucket & Seed Data

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Profiles
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Automatically create profile on Supabase Auth signup (works with email confirmation disabled)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, name)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(trim(NEW.raw_user_meta_data->>'name'), ''), split_part(NEW.email, '@', 1))
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 2. Recipes
CREATE TABLE IF NOT EXISTS public.recipes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  is_public BOOLEAN NOT NULL DEFAULT false,
  title TEXT NOT NULL CHECK (char_length(trim(title)) > 0),
  description TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL CHECK (
    category IN (
      'Breakfast', 'Lunch', 'Dinner', 'Snacks', 'Desserts',
      'Beverages', 'Appetizers', 'Main Courses', 'Side Dishes'
    )
  ),
  difficulty TEXT NOT NULL CHECK (difficulty IN ('Easy', 'Medium', 'Hard')),
  prep_time INTEGER NOT NULL DEFAULT 0 CHECK (prep_time >= 0),
  cook_time INTEGER NOT NULL DEFAULT 0 CHECK (cook_time >= 0),
  servings INTEGER NOT NULL DEFAULT 2 CHECK (servings > 0),
  calories INTEGER CHECK (calories IS NULL OR calories >= 0),
  source_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Recipe Ingredients
CREATE TABLE IF NOT EXISTS public.recipe_ingredients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipe_id UUID NOT NULL REFERENCES public.recipes(id) ON DELETE CASCADE,
  ingredient_name TEXT NOT NULL CHECK (char_length(trim(ingredient_name)) > 0),
  quantity NUMERIC NOT NULL DEFAULT 1 CHECK (quantity >= 0),
  unit TEXT NOT NULL DEFAULT '',
  is_optional BOOLEAN NOT NULL DEFAULT false,
  sort_order INTEGER NOT NULL DEFAULT 0
);

-- 4. Recipe Steps
CREATE TABLE IF NOT EXISTS public.recipe_steps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipe_id UUID NOT NULL REFERENCES public.recipes(id) ON DELETE CASCADE,
  step_number INTEGER NOT NULL CHECK (step_number > 0),
  instruction TEXT NOT NULL CHECK (char_length(trim(instruction)) > 0),
  UNIQUE (recipe_id, step_number)
);

-- 5. Kitchen Inventory
CREATE TABLE IF NOT EXISTS public.kitchen_inventory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  ingredient_name TEXT NOT NULL CHECK (char_length(trim(ingredient_name)) > 0),
  quantity NUMERIC NOT NULL DEFAULT 1 CHECK (quantity >= 0),
  unit TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL CHECK (
    category IN (
      'Vegetables', 'Fruits', 'Meat', 'Seafood', 'Dairy',
      'Grains', 'Spices', 'Condiments', 'Baking Ingredients', 'Other'
    )
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6. Favorite Recipes
CREATE TABLE IF NOT EXISTS public.favorite_recipes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  recipe_id UUID NOT NULL REFERENCES public.recipes(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, recipe_id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_recipes_user_id ON public.recipes(user_id);
CREATE INDEX IF NOT EXISTS idx_recipes_public ON public.recipes(is_public);
CREATE INDEX IF NOT EXISTS idx_recipes_category ON public.recipes(category);
CREATE INDEX IF NOT EXISTS idx_recipe_ingredients_recipe_id ON public.recipe_ingredients(recipe_id);
CREATE INDEX IF NOT EXISTS idx_recipe_steps_recipe_id ON public.recipe_steps(recipe_id);
CREATE INDEX IF NOT EXISTS idx_kitchen_inventory_user_id ON public.kitchen_inventory(user_id);
CREATE INDEX IF NOT EXISTS idx_favorite_recipes_user_id ON public.favorite_recipes(user_id);

-- Row Level Security
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recipes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recipe_ingredients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recipe_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kitchen_inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.favorite_recipes ENABLE ROW LEVEL SECURITY;

-- Profiles Policies
CREATE POLICY profiles_select_own ON public.profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY profiles_insert_own ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY profiles_update_own ON public.profiles FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
CREATE POLICY profiles_delete_own ON public.profiles FOR DELETE USING (auth.uid() = id);

-- Recipes Policies
CREATE POLICY recipes_select_own_or_public ON public.recipes FOR SELECT USING (is_public = true OR auth.uid() = user_id);
CREATE POLICY recipes_insert_own ON public.recipes FOR INSERT WITH CHECK (auth.uid() = user_id AND is_public = false);
CREATE POLICY recipes_update_own ON public.recipes FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY recipes_delete_own ON public.recipes FOR DELETE USING (auth.uid() = user_id);

-- Recipe Ingredients Policies
CREATE POLICY recipe_ingredients_select ON public.recipe_ingredients FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.recipes r WHERE r.id = recipe_id AND (r.is_public = true OR r.user_id = auth.uid()))
);
CREATE POLICY recipe_ingredients_insert ON public.recipe_ingredients FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM public.recipes r WHERE r.id = recipe_id AND r.user_id = auth.uid())
);
CREATE POLICY recipe_ingredients_update ON public.recipe_ingredients FOR UPDATE USING (
  EXISTS (SELECT 1 FROM public.recipes r WHERE r.id = recipe_id AND r.user_id = auth.uid())
);
CREATE POLICY recipe_ingredients_delete ON public.recipe_ingredients FOR DELETE USING (
  EXISTS (SELECT 1 FROM public.recipes r WHERE r.id = recipe_id AND r.user_id = auth.uid())
);

-- Recipe Steps Policies
CREATE POLICY recipe_steps_select ON public.recipe_steps FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.recipes r WHERE r.id = recipe_id AND (r.is_public = true OR r.user_id = auth.uid()))
);
CREATE POLICY recipe_steps_insert ON public.recipe_steps FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM public.recipes r WHERE r.id = recipe_id AND r.user_id = auth.uid())
);
CREATE POLICY recipe_steps_update ON public.recipe_steps FOR UPDATE USING (
  EXISTS (SELECT 1 FROM public.recipes r WHERE r.id = recipe_id AND r.user_id = auth.uid())
);
CREATE POLICY recipe_steps_delete ON public.recipe_steps FOR DELETE USING (
  EXISTS (SELECT 1 FROM public.recipes r WHERE r.id = recipe_id AND r.user_id = auth.uid())
);

-- Kitchen Inventory Policies
CREATE POLICY kitchen_inventory_select_own ON public.kitchen_inventory FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY kitchen_inventory_insert_own ON public.kitchen_inventory FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY kitchen_inventory_update_own ON public.kitchen_inventory FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY kitchen_inventory_delete_own ON public.kitchen_inventory FOR DELETE USING (auth.uid() = user_id);

-- Favorite Recipes Policies
CREATE POLICY favorite_recipes_select_own ON public.favorite_recipes FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY favorite_recipes_insert_own ON public.favorite_recipes FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY favorite_recipes_delete_own ON public.favorite_recipes FOR DELETE USING (auth.uid() = user_id);

-- Supabase Storage Bucket & Policies for Recipe Images
INSERT INTO storage.buckets (id, name, public)
VALUES ('recipe-images', 'recipe-images', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY recipe_images_public_read ON storage.objects
  FOR SELECT USING (bucket_id = 'recipe-images');

CREATE POLICY recipe_images_user_insert ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'recipe-images'
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY recipe_images_user_update ON storage.objects
  FOR UPDATE USING (
    bucket_id = 'recipe-images'
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY recipe_images_user_delete ON storage.objects
  FOR DELETE USING (
    bucket_id = 'recipe-images'
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
