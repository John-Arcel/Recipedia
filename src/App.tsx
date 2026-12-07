import { useCallback, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import {
  dashboardApi,
  favoritesApi,
  inventoryApi,
  recipesApi,
  type InventoryPayload,
  type RecipePayload,
} from './lib/api.ts';
import type {
  DashboardStats,
  ImportedRecipeDraft,
  KitchenInventoryItem,
  Recipe,
} from './types.ts';
import { LandingPage } from './components/LandingPage.tsx';
import { AuthPages } from './components/AuthPages.tsx';
import { AppShell, type AppRoute } from './components/AppShell.tsx';
import { OverviewPage } from './components/OverviewPage.tsx';
import { RecipeCollectionPage } from './components/RecipeCollectionPage.tsx';
import { KitchenInventoryPage } from './components/KitchenInventoryPage.tsx';
import { RecipeDetailPage } from './components/RecipeDetailPage.tsx';
import { CookingModePage } from './components/CookingModePage.tsx';
import { RecipeEditorPage } from './components/RecipeEditorPage.tsx';
import { RecipeImporterModal } from './components/RecipeImporterModal.tsx';
import { SettingsPage } from './components/SettingsPage.tsx';
import { ToastContainer, type ToastItem } from './components/Toast.tsx';

type PublicView = 'landing' | 'discover' | 'detail' | 'cooking' | 'login' | 'register';

function RecipediaApp() {
  const { user, loading: authLoading, logout, updateName, deleteAccount } = useAuth();

  const [publicView, setPublicView] = useState<PublicView>('landing');
  const [appRoute, setAppRoute] = useState<AppRoute>('overview');
  const [previousAppRoute, setPreviousAppRoute] = useState<AppRoute>('overview');

  const [discoverRecipes, setDiscoverRecipes] = useState<Recipe[]>([]);
  const [myRecipes, setMyRecipes] = useState<Recipe[]>([]);
  const [favoriteRecipes, setFavoriteRecipes] = useState<Recipe[]>([]);
  const [inventory, setInventory] = useState<KitchenInventoryItem[]>([]);
  const [dashboardStats, setDashboardStats] = useState<DashboardStats | null>(null);
  const [recentRecipes, setRecentRecipes] = useState<Recipe[]>([]);
  const [dataLoading, setDataLoading] = useState(false);

  const [selectedRecipe, setSelectedRecipe] = useState<Recipe | null>(null);
  const [editingRecipe, setEditingRecipe] = useState<Recipe | null>(null);
  const [importedDraft, setImportedDraft] = useState<ImportedRecipeDraft | null>(null);
  const [cookingServings, setCookingServings] = useState<number>(4);
  const [importerOpen, setImporterOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [whatIHaveEnabled, setWhatIHaveEnabled] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const pushToast = useCallback((type: 'success' | 'error', message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const loadPublicDiscover = useCallback(async () => {
    try {
      const res = await recipesApi.getDiscover();
      setDiscoverRecipes(res.recipes);
    } catch {
      // keep existing
    }
  }, []);

  const loadAuthenticatedData = useCallback(async () => {
    if (!user) return;
    setDataLoading(true);
    try {
      const [discRes, mineRes, favRes, invRes, dashRes] = await Promise.all([
        recipesApi.getDiscover(),
        recipesApi.getMine(),
        favoritesApi.list(),
        inventoryApi.list(),
        dashboardApi.get(),
      ]);
      setDiscoverRecipes(discRes.recipes);
      setMyRecipes(mineRes.recipes);
      setFavoriteRecipes(favRes.recipes);
      setInventory(invRes.items);
      setDashboardStats(dashRes.stats);
      setRecentRecipes(dashRes.recentRecipes);
    } catch (err: unknown) {
      pushToast(
        'error',
        err instanceof Error ? err.message : 'Unable to refresh your cookbook data.'
      );
    } finally {
      setDataLoading(false);
    }
  }, [user, pushToast]);

  useEffect(() => {
    loadPublicDiscover();
  }, [loadPublicDiscover]);

  useEffect(() => {
    if (user) {
      loadAuthenticatedData();
    } else {
      setMyRecipes([]);
      setFavoriteRecipes([]);
      setInventory([]);
      setDashboardStats(null);
      setRecentRecipes([]);
      setWhatIHaveEnabled(false);
    }
  }, [user, loadAuthenticatedData]);

  const handleToggleFavorite = async (recipe: Recipe) => {
    if (!user) {
      setPublicView('login');
      return;
    }
    const nextFav = !recipe.isFavorite;
    try {
      if (nextFav) {
        await favoritesApi.add(recipe.id);
        pushToast('success', `Saved "${recipe.title}" to Favorites.`);
      } else {
        await favoritesApi.remove(recipe.id);
        pushToast('success', `Removed "${recipe.title}" from Favorites.`);
      }

      if (selectedRecipe && selectedRecipe.id === recipe.id) {
        setSelectedRecipe({ ...selectedRecipe, isFavorite: nextFav });
      }
      await loadAuthenticatedData();
    } catch (err: unknown) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to update favorites.');
    }
  };

  const handleSaveRecipe = async (payload: RecipePayload, existingId?: string) => {
    try {
      let saved: Recipe;
      if (existingId) {
        const res = await recipesApi.update(existingId, payload);
        saved = res.recipe;
        pushToast('success', `Updated "${saved.title}".`);
      } else {
        const res = await recipesApi.create(payload);
        saved = res.recipe;
        pushToast('success', `Added "${saved.title}" to My Recipes.`);
      }
      setEditingRecipe(null);
      setImportedDraft(null);
      setSelectedRecipe(saved);
      setAppRoute('recipe-detail');
      await loadAuthenticatedData();
    } catch (err: unknown) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to save recipe.');
      throw err;
    }
  };

  const handleDeleteRecipe = async (recipe: Recipe) => {
    try {
      await recipesApi.remove(recipe.id);
      pushToast('success', `Deleted "${recipe.title}".`);
      setSelectedRecipe(null);
      setAppRoute('my-recipes');
      await loadAuthenticatedData();
    } catch (err: unknown) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to delete recipe.');
    }
  };

  const handleCloneToMine = async (recipe: Recipe) => {
    try {
      const res = await recipesApi.cloneToMine(recipe.id);
      pushToast('success', `Saved "${res.recipe.title}" to My Recipes.`);
      setSelectedRecipe(res.recipe);
      await loadAuthenticatedData();
    } catch (err: unknown) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to save recipe.');
    }
  };

  const handleAddInventory = async (payload: InventoryPayload) => {
    await inventoryApi.create(payload);
    pushToast('success', `Added ${payload.ingredientName} to Kitchen Inventory.`);
    await loadAuthenticatedData();
  };

  const handleUpdateInventory = async (id: string, payload: InventoryPayload) => {
    await inventoryApi.update(id, payload);
    pushToast('success', `Updated ${payload.ingredientName}.`);
    await loadAuthenticatedData();
  };

  const handleDeleteInventory = async (id: string) => {
    await inventoryApi.remove(id);
    pushToast('success', 'Ingredient removed from Kitchen Inventory.');
    await loadAuthenticatedData();
  };

  const handleAddStarterPantry = async () => {
    try {
      await inventoryApi.addStarter();
      pushToast('success', 'Starter pantry staples added to your kitchen inventory.');
      await loadAuthenticatedData();
    } catch (err: unknown) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to add starter pantry.');
    }
  };

  const openRecipeDetailAuthenticated = (recipe: Recipe, fromRoute: AppRoute) => {
    setPreviousAppRoute(fromRoute);
    setSelectedRecipe(recipe);
    setAppRoute('recipe-detail');
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#FAF8F4] flex items-center justify-center">
        <div className="text-center space-y-2">
          <span className="font-serif text-2xl font-semibold text-[#221F1B]">
            Recipedia
          </span>
          <p className="text-sm text-[#5C554B]">Opening your cookbook...</p>
        </div>
      </div>
    );
  }

  // Unauthenticated Public Routes
  if (!user) {
    if (publicView === 'login' || publicView === 'register') {
      return (
        <>
          <AuthPages
            mode={publicView}
            onSwitchMode={(m) => setPublicView(m)}
            onBackHome={() => setPublicView('landing')}
            onSuccess={() => {
              setAppRoute('overview');
              pushToast('success', 'Welcome to Recipedia.');
            }}
          />
          <ToastContainer toasts={toasts} onDismiss={dismissToast} />
        </>
      );
    }

    if (publicView === 'cooking' && selectedRecipe) {
      return (
        <CookingModePage
          recipe={selectedRecipe}
          servings={cookingServings}
          onExit={() => setPublicView('detail')}
        />
      );
    }

    if (publicView === 'detail' && selectedRecipe) {
      return (
        <div className="min-h-screen bg-[#FAF8F4] text-[#221F1B]">
          <header className="sticky top-0 z-30 bg-[#FAF8F4]/95 backdrop-blur-sm border-b border-[#E5DEC9]">
            <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
              <button
                type="button"
                onClick={() => setPublicView('landing')}
                className="font-serif text-2xl font-semibold text-[#221F1B] cursor-pointer whitespace-nowrap shrink-0"
              >
                Recipedia
              </button>
              <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#5C554B]">
                <button type="button" onClick={() => setPublicView('landing')} className="hover:text-[#221F1B] cursor-pointer">
                  Home
                </button>
                <button type="button" onClick={() => setPublicView('discover')} className="hover:text-[#221F1B] cursor-pointer">
                  Discover
                </button>
                <button type="button" onClick={() => setPublicView('login')} className="hover:text-[#221F1B] cursor-pointer">
                  Sign In
                </button>
              </nav>
              <button
                type="button"
                onClick={() => setPublicView('register')}
                className="px-4 py-2 text-sm font-medium text-white bg-[#4A5D3F] rounded-lg cursor-pointer whitespace-nowrap shrink-0"
              >
                Get Started
              </button>
            </div>
          </header>
          <main className="p-6 sm:p-10">
            <RecipeDetailPage
              recipe={selectedRecipe}
              inventory={[]}
              isAuthenticated={false}
              onBack={() => setPublicView('discover')}
              onStartCooking={(s) => {
                setCookingServings(s);
                setPublicView('cooking');
              }}
              onToggleFavorite={() => setPublicView('login')}
              onEdit={() => setPublicView('login')}
              onDelete={async () => {}}
              onSaveToCookbook={async () => setPublicView('login')}
            />
          </main>
        </div>
      );
    }

    if (publicView === 'discover') {
      return (
        <div className="min-h-screen bg-[#FAF8F4] text-[#221F1B]">
          <header className="sticky top-0 z-30 bg-[#FAF8F4]/95 backdrop-blur-sm border-b border-[#E5DEC9]">
            <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
              <button
                type="button"
                onClick={() => setPublicView('landing')}
                className="font-serif text-2xl font-semibold text-[#221F1B] cursor-pointer whitespace-nowrap shrink-0"
              >
                Recipedia
              </button>
              <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#5C554B]">
                <button type="button" onClick={() => setPublicView('landing')} className="hover:text-[#221F1B] cursor-pointer">
                  Home
                </button>
                <button type="button" onClick={() => setPublicView('discover')} className="text-[#221F1B] cursor-pointer">
                  Discover
                </button>
                <button type="button" onClick={() => setPublicView('login')} className="hover:text-[#221F1B] cursor-pointer">
                  Sign In
                </button>
              </nav>
              <button
                type="button"
                onClick={() => setPublicView('register')}
                className="px-4 py-2 text-sm font-medium text-white bg-[#4A5D3F] rounded-lg cursor-pointer whitespace-nowrap shrink-0"
              >
                Get Started
              </button>
            </div>
          </header>
          <main className="max-w-7xl mx-auto px-6 py-10">
            <RecipeCollectionPage
              mode="discover"
              recipes={discoverRecipes}
              inventory={[]}
              loading={false}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              whatIHaveEnabled={false}
              onWhatIHaveChange={() => setPublicView('login')}
              onSelectRecipe={(r) => {
                setSelectedRecipe(r);
                setPublicView('detail');
              }}
              onToggleFavorite={() => setPublicView('login')}
              isGuest
            />
          </main>
        </div>
      );
    }

    return (
      <>
        <LandingPage
          featuredRecipes={discoverRecipes}
          onNavigateAuth={(m) => setPublicView(m)}
          onExploreRecipes={() => setPublicView('discover')}
          onSelectRecipe={(r) => {
            setSelectedRecipe(r);
            setPublicView('detail');
          }}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  // Authenticated Full-Screen Cooking Mode
  if (appRoute === 'cooking-mode' && selectedRecipe) {
    return (
      <>
        <CookingModePage
          recipe={selectedRecipe}
          servings={cookingServings}
          onExit={() => setAppRoute('recipe-detail')}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  return (
    <>
      <AppShell
        user={user}
        currentRoute={appRoute}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onNavigate={(r) => setAppRoute(r)}
        onAddRecipe={() => {
          setEditingRecipe(null);
          setImportedDraft(null);
          setAppRoute('recipe-editor');
        }}
        onOpenImporter={() => setImporterOpen(true)}
        onLogout={async () => {
          await logout();
          setPublicView('landing');
          pushToast('success', 'You have signed out.');
        }}
      >
        {appRoute === 'overview' && (
          <OverviewPage
            userName={user.name}
            stats={dashboardStats}
            recentRecipes={recentRecipes}
            discoverRecipes={discoverRecipes}
            inventory={inventory}
            loading={dataLoading}
            onSelectRecipe={(r) => openRecipeDetailAuthenticated(r, 'overview')}
            onToggleFavorite={handleToggleFavorite}
            onAddRecipe={() => {
              setEditingRecipe(null);
              setImportedDraft(null);
              setAppRoute('recipe-editor');
            }}
            onImportRecipe={() => setImporterOpen(true)}
            onGoToInventory={() => setAppRoute('inventory')}
            onGoToDiscover={(activateWhatIHave) => {
              if (activateWhatIHave) setWhatIHaveEnabled(true);
              setAppRoute('discover');
            }}
          />
        )}

        {appRoute === 'my-recipes' && (
          <RecipeCollectionPage
            mode="my-recipes"
            recipes={myRecipes}
            inventory={inventory}
            loading={dataLoading}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            whatIHaveEnabled={whatIHaveEnabled}
            onWhatIHaveChange={setWhatIHaveEnabled}
            onSelectRecipe={(r) => openRecipeDetailAuthenticated(r, 'my-recipes')}
            onToggleFavorite={handleToggleFavorite}
            onAddRecipe={() => {
              setEditingRecipe(null);
              setImportedDraft(null);
              setAppRoute('recipe-editor');
            }}
            onImportRecipe={() => setImporterOpen(true)}
            onGoToInventory={() => setAppRoute('inventory')}
          />
        )}

        {appRoute === 'discover' && (
          <RecipeCollectionPage
            mode="discover"
            recipes={[...myRecipes, ...discoverRecipes]}
            inventory={inventory}
            loading={dataLoading}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            whatIHaveEnabled={whatIHaveEnabled}
            onWhatIHaveChange={setWhatIHaveEnabled}
            onSelectRecipe={(r) => openRecipeDetailAuthenticated(r, 'discover')}
            onToggleFavorite={handleToggleFavorite}
            onGoToInventory={() => setAppRoute('inventory')}
          />
        )}

        {appRoute === 'favorites' && (
          <RecipeCollectionPage
            mode="favorites"
            recipes={favoriteRecipes}
            inventory={inventory}
            loading={dataLoading}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            whatIHaveEnabled={whatIHaveEnabled}
            onWhatIHaveChange={setWhatIHaveEnabled}
            onSelectRecipe={(r) => openRecipeDetailAuthenticated(r, 'favorites')}
            onToggleFavorite={handleToggleFavorite}
            onGoToInventory={() => setAppRoute('inventory')}
          />
        )}

        {appRoute === 'inventory' && (
          <KitchenInventoryPage
            items={inventory}
            loading={dataLoading}
            onAdd={handleAddInventory}
            onUpdate={handleUpdateInventory}
            onDelete={handleDeleteInventory}
            onAddStarter={handleAddStarterPantry}
            onExploreWhatIHave={() => {
              setWhatIHaveEnabled(true);
              setAppRoute('discover');
            }}
          />
        )}

        {appRoute === 'recipe-detail' && selectedRecipe && (
          <RecipeDetailPage
            recipe={selectedRecipe}
            inventory={inventory}
            isAuthenticated
            onBack={() => setAppRoute(previousAppRoute)}
            onStartCooking={(s) => {
              setCookingServings(s);
              setAppRoute('cooking-mode');
            }}
            onToggleFavorite={handleToggleFavorite}
            onEdit={(r) => {
              setEditingRecipe(r);
              setImportedDraft(null);
              setAppRoute('recipe-editor');
            }}
            onDelete={handleDeleteRecipe}
            onSaveToCookbook={handleCloneToMine}
          />
        )}

        {appRoute === 'recipe-editor' && (
          <RecipeEditorPage
            initialRecipe={editingRecipe}
            importedDraft={importedDraft}
            onSave={handleSaveRecipe}
            onCancel={() => {
              setEditingRecipe(null);
              setImportedDraft(null);
              setAppRoute(selectedRecipe ? 'recipe-detail' : 'my-recipes');
            }}
          />
        )}

        {appRoute === 'settings' && (
          <SettingsPage
            user={user}
            onUpdateName={async (n) => {
              await updateName(n);
              pushToast('success', 'Profile updated.');
            }}
            onLogout={async () => {
              await logout();
              setPublicView('landing');
              pushToast('success', 'Signed out.');
            }}
            onDeleteAccount={async () => {
              await deleteAccount();
              setPublicView('landing');
              pushToast('success', 'Your account has been deleted.');
            }}
          />
        )}
      </AppShell>

      <RecipeImporterModal
        open={importerOpen}
        onClose={() => setImporterOpen(false)}
        onExtracted={(draft) => {
          setImporterOpen(false);
          setEditingRecipe(null);
          setImportedDraft(draft);
          setAppRoute('recipe-editor');
        }}
        onManualEntry={() => {
          setEditingRecipe(null);
          setImportedDraft(null);
          setAppRoute('recipe-editor');
        }}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <RecipediaApp />
    </AuthProvider>
  );
}
