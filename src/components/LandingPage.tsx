import { useState } from 'react';
import { ArrowRight, BookOpen, ChefHat, Link2, Menu, PackageCheck, Sparkles, X } from 'lucide-react';
import type { Recipe } from '../types.ts';
import { RecipeCard } from './RecipeCard.tsx';

interface LandingPageProps {
  featuredRecipes: Recipe[];
  onNavigateAuth: (mode: 'login' | 'register') => void;
  onExploreRecipes: () => void;
  onSelectRecipe: (recipe: Recipe) => void;
}

export function LandingPage({
  featuredRecipes,
  onNavigateAuth,
  onExploreRecipes,
  onSelectRecipe,
}: LandingPageProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#221F1B] flex flex-col">
      {/* Top Bar Contract: 3 zones */}
      <header className="sticky top-0 z-40 bg-[#FAF8F4]/95 backdrop-blur-sm border-b border-[#E5DEC9]">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark */}
          <a
            href="#home"
            className="font-serif text-2xl font-semibold tracking-tight text-[#221F1B] whitespace-nowrap shrink-0"
          >
            Recipedia
          </a>

          {/* Zone 2: Nav Links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#5C554B]">
            <a
              href="#home"
              className="hover:text-[#221F1B] transition-colors whitespace-nowrap shrink-0"
            >
              Home
            </a>
            <button
              type="button"
              onClick={onExploreRecipes}
              className="hover:text-[#221F1B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Discover
            </button>
            <a
              href="#features"
              className="hover:text-[#221F1B] transition-colors whitespace-nowrap shrink-0"
            >
              Features
            </a>
            <button
              type="button"
              onClick={() => onNavigateAuth('login')}
              className="hover:text-[#221F1B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          </nav>

          {/* Zone 3: Primary CTA */}
          <div className="hidden md:flex items-center shrink-0">
            <button
              type="button"
              onClick={() => onNavigateAuth('register')}
              className="px-5 py-2 text-sm font-medium text-white bg-[#4A5D3F] hover:bg-[#3D4E33] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Get Started
            </button>
          </div>

          {/* Mobile Menu Trigger */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="md:hidden p-2 text-[#221F1B] cursor-pointer"
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[#E5DEC9] bg-[#FAF8F4] px-6 py-4 flex flex-col gap-3">
            <a
              href="#home"
              onClick={() => setMobileMenuOpen(false)}
              className="py-2 text-sm font-medium text-[#221F1B]"
            >
              Home
            </a>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onExploreRecipes();
              }}
              className="py-2 text-left text-sm font-medium text-[#221F1B]"
            >
              Discover
            </button>
            <a
              href="#features"
              onClick={() => setMobileMenuOpen(false)}
              className="py-2 text-sm font-medium text-[#221F1B]"
            >
              Features
            </a>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigateAuth('login');
              }}
              className="py-2 text-left text-sm font-medium text-[#221F1B]"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigateAuth('register');
              }}
              className="mt-1 px-4 py-2.5 text-sm font-medium text-white bg-[#4A5D3F] rounded-lg text-center"
            >
              Get Started
            </button>
          </div>
        )}
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section id="home" className="max-w-7xl mx-auto px-6 py-14 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-5">
              <p className="text-xs uppercase tracking-widest text-[#4A5D3F] font-medium">
                Digital Cookbook &amp; Kitchen Pantry
              </p>
              <h1
                className="mt-4 font-serif font-semibold text-[#221F1B] leading-[1.1] tracking-tight"
                style={{
                  fontSize: 'clamp(2.35rem, 4vw, 3.65rem)',
                  textWrap: 'balance',
                }}
              >
                Your recipes. Your kitchen. Your inspiration.
              </h1>
              <p className="mt-5 text-base lg:text-lg text-[#5C554B] leading-relaxed max-w-xl">
                Discover, organize, and save the recipes you love. Make the most of the ingredients you already have and bring your next meal to life with Recipedia.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => onNavigateAuth('register')}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium text-white bg-[#4A5D3F] hover:bg-[#3D4E33] rounded-lg transition-colors cursor-pointer"
                >
                  <span>Get Started</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onExploreRecipes}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium text-[#221F1B] bg-[#F3EFE7] hover:bg-[#E5DEC9] border border-[#E5DEC9] rounded-lg transition-colors cursor-pointer"
                >
                  <span>Explore Recipes</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="aspect-[16/9] w-full rounded-2xl overflow-hidden border border-[#E5DEC9] bg-[#F3EFE7]">
                <img
                  src="/src/assets/images/hero_culinary_table_1796636461180.jpg"
                  alt="Handmade pappardelle pasta with blistered cherry tomatoes and crusty sourdough bread on a limestone kitchen counter"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Curated Recipes Preview */}
        {featuredRecipes.length > 0 && (
          <section className="border-t border-[#E5DEC9] bg-[#F3EFE7]/55 py-16">
            <div className="max-w-7xl mx-auto px-6">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
                <div>
                  <p className="text-xs uppercase tracking-widest text-[#4A5D3F] font-medium">
                    From the Kitchen
                  </p>
                  <h2 className="mt-2 font-serif text-3xl font-semibold text-[#221F1B]">
                    Seasonal Favorites to Cook Tonight
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={onExploreRecipes}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-[#4A5D3F] hover:text-[#3D4E33] cursor-pointer whitespace-nowrap"
                >
                  <span>Browse all recipes</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
                {featuredRecipes.slice(0, 3).map((recipe) => (
                  <RecipeCard
                    key={recipe.id}
                    recipe={recipe}
                    onSelect={onSelectRecipe}
                    showFavoriteButton={false}
                  />
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Features Section */}
        <section id="features" className="max-w-7xl mx-auto px-6 py-20">
          <div className="max-w-2xl mb-12">
            <p className="text-xs uppercase tracking-widest text-[#4A5D3F] font-medium">
              Crafted for Home Cooks
            </p>
            <h2 className="mt-2 font-serif text-3xl lg:text-4xl font-semibold text-[#221F1B]">
              Everything your cookbook and pantry need in one calm place.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-6 gap-6">
            <div className="md:col-span-3 bg-white border border-[#E5DEC9] rounded-xl p-7">
              <div className="w-10 h-10 rounded-lg bg-[#F3EFE7] flex items-center justify-center text-[#4A5D3F]">
                <Sparkles className="w-5 h-5" />
              </div>
              <h3 className="mt-5 font-serif text-2xl font-semibold text-[#221F1B]">
                What I Have
              </h3>
              <p className="mt-2.5 text-sm text-[#5C554B] leading-relaxed">
                Flip on What I Have to match your kitchen inventory against every recipe. See dishes you can cook immediately with exact quantities, plus Almost There recipes missing just one or two staples.
              </p>
            </div>

            <div className="md:col-span-3 bg-white border border-[#E5DEC9] rounded-xl p-7">
              <div className="w-10 h-10 rounded-lg bg-[#F3EFE7] flex items-center justify-center text-[#4A5D3F]">
                <BookOpen className="w-5 h-5" />
              </div>
              <h3 className="mt-5 font-serif text-2xl font-semibold text-[#221F1B]">
                Personal Cookbook
              </h3>
              <p className="mt-2.5 text-sm text-[#5C554B] leading-relaxed">
                Build your private collection with structured ingredients, clear step-by-step instructions, cover photography, and live serving scaling that never overwrites your original recipe.
              </p>
            </div>

            <div className="md:col-span-2 bg-white border border-[#E5DEC9] rounded-xl p-7">
              <div className="w-10 h-10 rounded-lg bg-[#F3EFE7] flex items-center justify-center text-[#4A5D3F]">
                <Link2 className="w-5 h-5" />
              </div>
              <h3 className="mt-5 font-serif text-xl font-semibold text-[#221F1B]">
                Recipe Importer
              </h3>
              <p className="mt-2 text-sm text-[#5C554B] leading-relaxed">
                Paste any recipe link to extract ingredients, timing, and steps automatically, then refine every detail before saving.
              </p>
            </div>

            <div className="md:col-span-2 bg-white border border-[#E5DEC9] rounded-xl p-7">
              <div className="w-10 h-10 rounded-lg bg-[#F3EFE7] flex items-center justify-center text-[#4A5D3F]">
                <PackageCheck className="w-5 h-5" />
              </div>
              <h3 className="mt-5 font-serif text-xl font-semibold text-[#221F1B]">
                Kitchen Inventory
              </h3>
              <p className="mt-2 text-sm text-[#5C554B] leading-relaxed">
                Keep track of vegetables, dairy, grains, and spices by category and quantity so meal planning starts with what is on your shelf.
              </p>
            </div>

            <div className="md:col-span-2 bg-white border border-[#E5DEC9] rounded-xl p-7">
              <div className="w-10 h-10 rounded-lg bg-[#F3EFE7] flex items-center justify-center text-[#4A5D3F]">
                <ChefHat className="w-5 h-5" />
              </div>
              <h3 className="mt-5 font-serif text-xl font-semibold text-[#221F1B]">
                Interactive Cooking Mode
              </h3>
              <p className="mt-2 text-sm text-[#5C554B] leading-relaxed">
                Step through instructions in large, distraction-free typography with an interactive ingredient prep checklist and clear progress.
              </p>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section className="border-t border-[#E5DEC9] bg-[#F3EFE7]/60 py-20">
          <div className="max-w-7xl mx-auto px-6">
            <div className="max-w-xl mb-12">
              <p className="text-xs uppercase tracking-widest text-[#4A5D3F] font-medium">
                How It Works
              </p>
              <h2 className="mt-2 font-serif text-3xl font-semibold text-[#221F1B]">
                Three quiet steps from pantry to table.
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              <div className="border-t border-[#E5DEC9] pt-6">
                <span className="font-mono text-xs text-[#4A5D3F] font-medium">01.</span>
                <h3 className="mt-3 font-serif text-xl font-semibold text-[#221F1B]">
                  Discover and save recipes
                </h3>
                <p className="mt-2 text-sm text-[#5C554B] leading-relaxed">
                  Explore seasonal dishes, import favorites from the web, or write your own family recipes with clean ingredient lists.
                </p>
              </div>
              <div className="border-t border-[#E5DEC9] pt-6">
                <span className="font-mono text-xs text-[#4A5D3F] font-medium">02.</span>
                <h3 className="mt-3 font-serif text-xl font-semibold text-[#221F1B]">
                  Manage the ingredients in your kitchen
                </h3>
                <p className="mt-2 text-sm text-[#5C554B] leading-relaxed">
                  Log what is currently in your fridge and pantry with quantities and units so your inventory stays accurate.
                </p>
              </div>
              <div className="border-t border-[#E5DEC9] pt-6">
                <span className="font-mono text-xs text-[#4A5D3F] font-medium">03.</span>
                <h3 className="mt-3 font-serif text-xl font-semibold text-[#221F1B]">
                  Find out what you can cook
                </h3>
                <p className="mt-2 text-sm text-[#5C554B] leading-relaxed">
                  Activate What I Have to filter for meals ready right now, adjust servings, and cook step by step.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-[#E5DEC9] bg-[#FAF8F4] py-12">
        <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
          <div className="max-w-sm">
            <span className="font-serif text-xl font-semibold text-[#221F1B]">
              Recipedia
            </span>
            <p className="mt-2 text-sm text-[#5C554B]">
              Your personal digital cookbook and kitchen inventory companion for calm, inspired home cooking.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-sm text-[#5C554B]">
            <a href="#home" className="hover:text-[#221F1B]">Home</a>
            <button type="button" onClick={onExploreRecipes} className="hover:text-[#221F1B] cursor-pointer">
              Discover
            </button>
            <a href="#features" className="hover:text-[#221F1B]">Features</a>
            <button type="button" onClick={() => onNavigateAuth('login')} className="hover:text-[#221F1B] cursor-pointer">
              Sign In
            </button>
            <button type="button" onClick={() => onNavigateAuth('register')} className="hover:text-[#221F1B] cursor-pointer">
              Get Started
            </button>
          </div>
          <p className="text-xs text-[#5C554B]">
            &copy; {new Date().getFullYear()} Recipedia. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}
