# Recipedia

Recipedia is a personal digital cookbook, recipe discovery platform, and kitchen inventory companion. It helps home cooks organize custom and imported recipes, track ingredients currently in their kitchen, and discover what they can prepare right away with **What I Have**.

## Features

- **Simple Authentication**: Register with Name, Email, and Password with immediate access (no email verification friction) and persistent server-verified sessions.
- **Personal Cookbook (`My Recipes`)**: Create, edit, organize, search, filter, sort, and delete personal recipes with structured ingredients, optional ingredient flags, ordered cooking steps, and uploaded cover images.
- **Recipe Discovery (`Discover`)**: Browse curated seasonal recipes across Breakfast, Lunch, Dinner, Appetizers, Main Courses, Side Dishes, Desserts, Snacks, and Beverages.
- **Kitchen Inventory & `What I Have`**: Track ingredients by category, quantity, and unit. Toggle **What I Have** (defaults to `OFF`) to strictly filter recipes whose required ingredients and quantities are available in your kitchen, plus view **Almost There** recipes missing just 1–2 items.
- **Recipe Importer**: Paste a recipe webpage URL to extract Schema.org JSON-LD recipe data into an editable preview before saving, with SSRF protection and manual fallback.
- **Serving Adjustment & Interactive Cooking Mode**: Dynamically scale ingredient quantities by serving count without modifying the saved recipe, check off prepped ingredients, and follow steps in a distraction-free Cooking Mode.
- **Favorites & Settings**: Bookmark recipes without duplicates, update your profile display name, or delete your account cleanly.

## Technology Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Lucide Icons
- **Backend**: Express (`server.ts`) with Vite middleware in development
- **Database**: Relational SQLite (`node:sqlite`) in `data/recipedia.db` with foreign keys, cascading deletes, indexes, and server-side ownership enforcement; PostgreSQL + RLS reference migration provided in `migrations/001_initial_schema.sql`
- **Authentication**: `scrypt` password hashing with random per-user salt, SHA-256 hashed session tokens, `HttpOnly` session cookies, and CSRF header/origin checks

## Environment Configuration

See `.env.example` for optional environment variables. No external secrets are required to run locally.

## Running Locally

```bash
# Install dependencies
npm install

# Run full-stack development server on port 3000
npm run dev

# Type-check and build for production
npm run lint
npm run build
npm run start
```
