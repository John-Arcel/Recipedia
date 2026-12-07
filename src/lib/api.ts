import type {
  DashboardStats,
  ImportedRecipeDraft,
  InventoryCategory,
  KitchenInventoryItem,
  Recipe,
  RecipeCategory,
  RecipeDifficulty,
  RecipeIngredient,
  RecipeStep,
  UserProfile,
} from '../types.ts';

let inMemoryToken: string | null = null;

export function setInMemoryAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  headers.set('X-Requested-With', 'XMLHttpRequest');
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (inMemoryToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }

  const res = await fetch(path, {
    ...options,
    headers,
    credentials: 'include',
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : null;

  if (!res.ok) {
    const message =
      (data && typeof data.error === 'string' && data.error) ||
      `Request failed (${res.status})`;
    throw new ApiError(message, res.status);
  }

  return data as T;
}

export interface RecipePayload {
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
}

export interface InventoryPayload {
  ingredientName: string;
  quantity: number;
  unit: string;
  category: InventoryCategory;
}

export const authApi = {
  me: () => apiFetch<{ user: UserProfile }>('/api/auth/me'),
  register: (payload: { name: string; email: string; password: string }) =>
    apiFetch<{ user: UserProfile; token: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (payload: { email: string; password: string }) =>
    apiFetch<{ user: UserProfile; token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  logout: () => apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  updateProfile: (name: string) =>
    apiFetch<{ user: UserProfile }>('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify({ name }),
    }),
  deleteAccount: () =>
    apiFetch<{ ok: boolean }>('/api/auth/account', { method: 'DELETE' }),
};

export const recipesApi = {
  getDiscover: () => apiFetch<{ recipes: Recipe[] }>('/api/recipes/discover'),
  getMine: () => apiFetch<{ recipes: Recipe[] }>('/api/recipes/mine'),
  getById: (id: string) => apiFetch<{ recipe: Recipe }>(`/api/recipes/${encodeURIComponent(id)}`),
  create: (payload: RecipePayload) =>
    apiFetch<{ recipe: Recipe }>('/api/recipes', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  update: (id: string, payload: RecipePayload) =>
    apiFetch<{ recipe: Recipe }>(`/api/recipes/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  remove: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/recipes/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  cloneToMine: (id: string) =>
    apiFetch<{ recipe: Recipe }>(`/api/recipes/${encodeURIComponent(id)}/clone`, {
      method: 'POST',
    }),
};

export const favoritesApi = {
  list: () => apiFetch<{ recipes: Recipe[] }>('/api/favorites'),
  add: (recipeId: string) =>
    apiFetch<{ ok: boolean }>(`/api/favorites/${encodeURIComponent(recipeId)}`, {
      method: 'POST',
    }),
  remove: (recipeId: string) =>
    apiFetch<{ ok: boolean }>(`/api/favorites/${encodeURIComponent(recipeId)}`, {
      method: 'DELETE',
    }),
};

export const inventoryApi = {
  list: () => apiFetch<{ items: KitchenInventoryItem[] }>('/api/inventory'),
  create: (payload: InventoryPayload) =>
    apiFetch<{ item: KitchenInventoryItem }>('/api/inventory', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  addStarter: () =>
    apiFetch<{ items: KitchenInventoryItem[] }>('/api/inventory/starter', {
      method: 'POST',
    }),
  update: (id: string, payload: InventoryPayload) =>
    apiFetch<{ item: KitchenInventoryItem }>(`/api/inventory/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  remove: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/inventory/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
};

export const dashboardApi = {
  get: () =>
    apiFetch<{ stats: DashboardStats; recentRecipes: Recipe[] }>('/api/dashboard'),
};

export const uploadsApi = {
  uploadImage: (dataUrl: string) =>
    apiFetch<{ url: string }>('/api/uploads', {
      method: 'POST',
      body: JSON.stringify({ dataUrl }),
    }),
};

export const importerApi = {
  importFromUrl: (url: string) =>
    apiFetch<{ draft: ImportedRecipeDraft }>('/api/recipes/import', {
      method: 'POST',
      body: JSON.stringify({ url }),
    }),
};
