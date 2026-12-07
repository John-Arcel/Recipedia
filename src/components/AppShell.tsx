import React, { useState } from 'react';
import {
  BookOpen,
  Compass,
  Heart,
  Home,
  Link2,
  LogOut,
  Menu,
  Package,
  Plus,
  Search,
  Settings,
  User,
  X,
} from 'lucide-react';
import type { UserProfile } from '../types.ts';

export type AppRoute =
  | 'overview'
  | 'my-recipes'
  | 'discover'
  | 'inventory'
  | 'favorites'
  | 'settings'
  | 'recipe-detail'
  | 'recipe-editor'
  | 'cooking-mode';

interface AppShellProps {
  user: UserProfile;
  currentRoute: AppRoute;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onNavigate: (route: AppRoute) => void;
  onAddRecipe: () => void;
  onOpenImporter: () => void;
  onLogout: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{ id: AppRoute; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Overview', icon: Home },
  { id: 'my-recipes', label: 'My Recipes', icon: BookOpen },
  { id: 'discover', label: 'Discover', icon: Compass },
  { id: 'inventory', label: 'Kitchen Inventory', icon: Package },
  { id: 'favorites', label: 'Favorites', icon: Heart },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function AppShell({
  user,
  currentRoute,
  searchQuery,
  onSearchChange,
  onNavigate,
  onAddRecipe,
  onOpenImporter,
  onLogout,
  children,
}: AppShellProps) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const isNavActive = (id: AppRoute) => {
    if (currentRoute === id) return true;
    return false;
  };

  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#221F1B] flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#F3EFE7] border-r border-[#E5DEC9]">
        <div className="h-16 px-6 flex items-center border-b border-[#E5DEC9]">
          <button
            type="button"
            onClick={() => onNavigate('overview')}
            className="font-serif text-2xl font-semibold tracking-tight text-[#221F1B] cursor-pointer"
          >
            Recipedia
          </button>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#4A5D3F] text-white'
                    : 'text-[#5C554B] hover:text-[#221F1B] hover:bg-[#E5DEC9]/60'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#E5DEC9] space-y-2">
          <button
            type="button"
            onClick={onAddRecipe}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#4A5D3F] hover:bg-[#3D4E33] rounded-lg transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Recipe</span>
          </button>
          <button
            type="button"
            onClick={onOpenImporter}
            className="w-full flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-[#221F1B] bg-white hover:bg-[#FAF8F4] border border-[#E5DEC9] rounded-lg transition-colors cursor-pointer"
          >
            <Link2 className="w-4 h-4 text-[#4A5D3F]" />
            <span>Import from URL</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Utility Bar */}
        <header className="sticky top-0 z-30 h-16 bg-[#FAF8F4]/95 backdrop-blur-sm border-b border-[#E5DEC9] px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 -ml-1 text-[#221F1B] cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="lg:hidden font-serif text-xl font-semibold text-[#221F1B] whitespace-nowrap shrink-0">
              Recipedia
            </span>

            {/* Global Search Bar */}
            <div className="hidden sm:flex items-center relative max-w-md w-full">
              <Search className="w-4 h-4 text-[#5C554B] absolute left-3 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  onSearchChange(e.target.value);
                  if (
                    currentRoute !== 'discover' &&
                    currentRoute !== 'my-recipes' &&
                    currentRoute !== 'favorites' &&
                    e.target.value.trim().length > 0
                  ) {
                    onNavigate('discover');
                  }
                }}
                placeholder="Search recipes, ingredients, or categories..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E5DEC9] rounded-lg focus:outline-none focus:border-[#4A5D3F]"
              />
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onAddRecipe}
              className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-[#4A5D3F] rounded-lg cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Recipe</span>
            </button>

            {/* User Profile Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((v) => !v)}
                className="flex items-center gap-2.5 px-3 py-1.5 rounded-lg bg-[#F3EFE7] hover:bg-[#E5DEC9] border border-[#E5DEC9] text-sm font-medium text-[#221F1B] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <span className="w-6 h-6 rounded-full bg-[#4A5D3F] text-white text-xs flex items-center justify-center font-semibold">
                  {user.name.charAt(0).toUpperCase()}
                </span>
                <span className="hidden sm:inline max-w-[140px] truncate">{user.name}</span>
              </button>

              {profileMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setProfileMenuOpen(false)}
                  />
                  <div className="absolute right-0 mt-2 w-56 bg-white border border-[#E5DEC9] rounded-xl shadow-lg py-2 z-40">
                    <div className="px-4 py-2 border-b border-[#E5DEC9]">
                      <p className="text-sm font-medium text-[#221F1B] truncate">{user.name}</p>
                      <p className="text-xs text-[#5C554B] truncate">{user.email}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        onNavigate('settings');
                      }}
                      className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-[#221F1B] hover:bg-[#F3EFE7] text-left cursor-pointer"
                    >
                      <User className="w-4 h-4 text-[#5C554B]" />
                      <span>Profile &amp; Settings</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        onLogout();
                      }}
                      className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-[#B56345] hover:bg-[#F3EFE7] text-left cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Mobile Slide-Over Drawer */}
        {mobileNavOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-[#221F1B]/45"
              onClick={() => setMobileNavOpen(false)}
            />
            <div className="relative w-72 max-w-[85vw] bg-[#F3EFE7] h-full flex flex-col border-r border-[#E5DEC9] z-10">
              <div className="h-16 px-5 flex items-center justify-between border-b border-[#E5DEC9]">
                <span className="font-serif text-xl font-semibold text-[#221F1B]">
                  Recipedia
                </span>
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(false)}
                  className="p-2 text-[#5C554B]"
                  aria-label="Close navigation"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-4 border-b border-[#E5DEC9]">
                <div className="relative">
                  <Search className="w-4 h-4 text-[#5C554B] absolute left-3 top-2.5 pointer-events-none" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => onSearchChange(e.target.value)}
                    placeholder="Search recipes..."
                    className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E5DEC9] rounded-lg"
                  />
                </div>
              </div>
              <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = isNavActive(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onNavigate(item.id);
                        setMobileNavOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium ${
                        active
                          ? 'bg-[#4A5D3F] text-white'
                          : 'text-[#5C554B] hover:text-[#221F1B] hover:bg-[#E5DEC9]/60'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
              <div className="p-4 border-t border-[#E5DEC9] space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileNavOpen(false);
                    onOpenImporter();
                  }}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium bg-white border border-[#E5DEC9] rounded-lg"
                >
                  <Link2 className="w-4 h-4 text-[#4A5D3F]" />
                  <span>Import from URL</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileNavOpen(false);
                    onLogout();
                  }}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-[#B56345] bg-white border border-[#E5DEC9] rounded-lg"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          </div>
        )}

        <main className="flex-1 p-5 sm:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
