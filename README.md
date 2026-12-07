# Recipedia

**Recipedia** is a personal digital cookbook and recipe discovery platform designed to help home cooks organize recipes, manage kitchen ingredients, and discover meals they can prepare using what they already have.

**Live Website:** https://recipedia.sabagkitjr.workers.dev

With features like **What I Have**, recipe importing, and an interactive cooking mode, Recipedia makes everyday meal planning and cooking more organized and convenient.

## Features

- **User Authentication** – Register and log in using Supabase Authentication, with persistent user sessions.
- **My Recipes** – Create, edit, search, filter, sort, and delete personal recipes with structured ingredients and cooking instructions.
- **Recipe Discovery** – Explore curated recipes across different categories, including breakfast, lunch, dinner, appetizers, desserts, snacks, and beverages.
- **Kitchen Inventory** – Manage available ingredients by category, quantity, and unit.
- **What I Have** – Filter recipes based on ingredients currently available in your kitchen. This feature is turned OFF by default.
- **Almost There** – Discover recipes that are missing only a small number of ingredients.
- **Recipe Importer** – Import recipes from supported webpage URLs using a Supabase Edge Function. Review and edit extracted recipe information before saving.
- **Serving Adjustment** – Dynamically adjust ingredient quantities based on your desired number of servings without changing the original recipe.
- **Cooking Mode** – Follow cooking instructions in a distraction-free interface and check off ingredients as you prepare them.
- **Favorites** – Bookmark recipes for convenient access and prevent duplicate favorites.
- **Profile Settings** – Update your profile information and manage your account.

## Technology Stack

| Category | Technology |
|---|---|
| Frontend | Blazor WebAssembly |
| Programming Language | C# |
| Framework | .NET 8 |
| Styling | Tailwind CSS |
| Icons | Lucide Icons |
| Backend Services | Supabase |
| Database | PostgreSQL |
| Authentication | Supabase Auth |
| Serverless Functions | Supabase Edge Functions |
| Hosting & Deployment | Cloudflare Workers |
| Deployment Configuration | Wrangler |

## Project Structure

```text
Recipedia/
├── Components/       # Reusable Blazor components
├── Models/           # Application data models
├── Pages/            # Application pages
├── Services/         # Application services and integrations
├── Shared/           # Shared layouts and UI elements
├── Styles/           # Tailwind CSS source files
├── supabase/         # Supabase configuration and functions
├── wwwroot/          # Static assets and application files
│
├── App.razor         # Root Blazor component
├── Program.cs        # Application entry point
├── _Imports.razor    # Shared Razor imports
├── Recipedia.csproj  # .NET project configuration
│
├── package.json      # Node.js scripts and dependencies
├── package-lock.json # Locked npm dependencies
├── tailwind.config.js
├── build.sh          # Cloudflare build script
├── wrangler.toml     # Cloudflare deployment configuration
└── README.md
```

## Deployment

Recipedia is deployed using **Cloudflare Workers** with static asset hosting.

The repository includes:

- `build.sh` – Installs the required .NET SDK, installs npm dependencies, builds Tailwind CSS, and publishes the Blazor application.
- `wrangler.toml` – Configures Cloudflare to serve the published application from `output/wwwroot`.

The deployment is connected to the GitHub repository, allowing new commits pushed to the configured production branch to trigger deployments automatically.

## License

This project was developed as an academic and personal software development project.
