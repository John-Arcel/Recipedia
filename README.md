# Recipedia — Blazor WebAssembly + Tailwind CSS + Supabase

This directory contains the complete **Blazor WebAssembly (`.NET 8`) + Tailwind CSS + Supabase** implementation of **Recipedia**.

## Prerequisites

- [.NET 8 SDK](https://dotnet.microsoft.com/download/dotnet/8.0)
- [Node.js 20+](https://nodejs.org/) (for building Tailwind CSS)
- A [Supabase](https://supabase.com/) project

## Supabase Setup

1. Open the SQL Editor in your Supabase project and execute `supabase/migrations/001_initial_schema.sql`. This creates:
   - `profiles`, `recipes`, `recipe_ingredients`, `recipe_steps`, `kitchen_inventory`, and `favorite_recipes`
   - Automatic `handle_new_user()` profile trigger
   - Row Level Security (RLS) policies on every table
   - The `recipe-images` Storage bucket and storage policies
2. In **Authentication → Providers → Email**, disable **Confirm email** so new users can register with Name, Email, and Password and access Recipedia immediately.
3. Deploy the URL importer Edge Function (`supabase/functions/import-recipe/index.ts`):
   ```bash
   supabase functions deploy import-recipe
   ```
4. Update `wwwroot/appsettings.json` with your Supabase Project URL and public Anon Key (never place a `service_role` key in `wwwroot/`).

## Build Tailwind CSS & Run Locally

```bash
cd blazor-wasm
npm install
npm run css:build
dotnet run
```

For live Tailwind rebuilds during development, run `npm run css:watch` in a second terminal alongside `dotnet watch`.
