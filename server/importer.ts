import dns from 'node:dns/promises';
import net from 'node:net';
import type { Response, Router } from 'express';
import { requireAuth, type AuthRequest } from './auth.ts';
import {
  RECIPE_CATEGORIES,
  type ImportedRecipeDraft,
  type RecipeCategory,
  type RecipeIngredient,
  type RecipeStep,
} from '../src/types.ts';

const MAX_HTML_BYTES = 2 * 1024 * 1024; // 2 MB
const FETCH_TIMEOUT_MS = 10000;

function isPrivateOrReservedIp(ip: string): boolean {
  // Handle IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1
  const normalized = ip.toLowerCase().startsWith('::ffff:') ? ip.slice(7) : ip;

  if (net.isIPv4(normalized)) {
    const parts = normalized.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
    if (a >= 224) return true; // Multicast & reserved
    return false;
  }

  if (net.isIPv6(normalized)) {
    const lower = normalized.toLowerCase();
    if (lower === '::' || lower === '::1') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // Unique local fc00::/7
    if (lower.startsWith('fe8') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) {
      return true; // Link-local fe80::/10
    }
    if (lower.startsWith('ff')) return true; // Multicast
    return false;
  }

  return true;
}

async function assertPublicHttpUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Please enter a valid web address starting with https:// or http://.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// and https:// recipe links are supported.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('URLs containing credentials are not permitted.');
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw new Error('Local or private network addresses cannot be imported.');
  }

  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error('Private or reserved IP addresses cannot be imported.');
    }
    return parsed;
  }

  let records: Array<{ address: string; family: number }>;
  try {
    records = await dns.lookup(host, { all: true });
  } catch {
    throw new Error('Could not reach that website hostname. Please check the URL and try again.');
  }

  if (!records || records.length === 0) {
    throw new Error('Website address could not be resolved.');
  }

  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw new Error('That address resolves to a restricted network and cannot be fetched.');
    }
  }

  return parsed;
}

async function safeFetchHtml(initialUrl: string): Promise<{ html: string; finalUrl: string }> {
  let currentUrl = initialUrl;

  for (let hop = 0; hop <= 3; hop++) {
    const validated = await assertPublicHttpUrl(currentUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    try {
      const response = await fetch(validated.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (compatible; RecipediaImporter/1.0; +https://recipedia.app)',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) {
          throw new Error('The website returned an incomplete redirect.');
        }
        currentUrl = new URL(location, validated).toString();
        continue;
      }

      if (response.status === 401 || response.status === 403 || response.status === 429) {
        throw new Error(
          'This website blocks automated recipe fetching. You can still enter the recipe manually below.'
        );
      }

      if (!response.ok) {
        throw new Error(
          `Unable to load that page (status ${response.status}). You can enter the recipe manually instead.`
        );
      }

      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      if (contentType && !contentType.includes('text/html') && !contentType.includes('application/xhtml')) {
        throw new Error('This link does not appear to point to an HTML recipe webpage.');
      }

      const reader = response.body?.getReader();
      if (!reader) {
        const text = await response.text();
        return { html: text.slice(0, MAX_HTML_BYTES), finalUrl: validated.toString() };
      }

      const chunks: Uint8Array[] = [];
      let totalBytes = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          totalBytes += value.byteLength;
          if (totalBytes > MAX_HTML_BYTES) {
            await reader.cancel();
            break;
          }
          chunks.push(value);
        }
      }

      const decoder = new TextDecoder('utf-8', { fatal: false });
      return {
        html: decoder.decode(Buffer.concat(chunks)),
        finalUrl: validated.toString(),
      };
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new Error('The website took too long to respond. Try again or enter the recipe manually.');
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error('Too many redirects while loading the recipe URL.');
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_m, code) => String.fromCharCode(Number(code)))
    .replace(/\s+/g, ' ')
    .trim();
}

function parseIsoDurationMinutes(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.max(0, Math.round(value));
  if (typeof value !== 'string') return 0;
  const trimmed = value.trim();
  const isoMatch = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/i.exec(trimmed);
  if (isoMatch) {
    const days = Number(isoMatch[1] || 0);
    const hours = Number(isoMatch[2] || 0);
    const mins = Number(isoMatch[3] || 0);
    const secs = Number(isoMatch[4] || 0);
    return days * 1440 + hours * 60 + mins + Math.round(secs / 60);
  }
  const numMatch = /(\d+)\s*(min|minute|minutes|hr|hour|hours)/i.exec(trimmed);
  if (numMatch) {
    const n = Number(numMatch[1]);
    return /hr|hour/i.test(numMatch[2]) ? n * 60 : n;
  }
  return 0;
}

function parseServings(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return Math.min(100, Math.round(value));
  }
  const text = Array.isArray(value) ? String(value[0] ?? '') : String(value ?? '');
  const match = /\d+/.exec(text);
  if (match) {
    const n = Number(match[0]);
    if (n > 0 && n <= 100) return n;
  }
  return 4;
}

function parseCalories(nutrition: unknown): number | null {
  if (!nutrition || typeof nutrition !== 'object') return null;
  const raw = (nutrition as Record<string, unknown>).calories;
  if (typeof raw === 'number' && Number.isFinite(raw)) return Math.round(raw);
  if (typeof raw === 'string') {
    const match = /\d+/.exec(raw);
    if (match) return Number(match[0]);
  }
  return null;
}

function mapCategory(raw: unknown): RecipeCategory {
  const text = (Array.isArray(raw) ? raw.join(' ') : String(raw ?? '')).toLowerCase();
  for (const cat of RECIPE_CATEGORIES) {
    if (text.includes(cat.toLowerCase())) return cat;
  }
  if (text.includes('morning') || text.includes('brunch')) return 'Breakfast';
  if (text.includes('dessert') || text.includes('cake') || text.includes('baking') || text.includes('sweet')) return 'Desserts';
  if (text.includes('drink') || text.includes('cocktail') || text.includes('smoothie')) return 'Beverages';
  if (text.includes('starter') || text.includes('dip')) return 'Appetizers';
  if (text.includes('side') || text.includes('salad')) return 'Side Dishes';
  if (text.includes('snack')) return 'Snacks';
  if (text.includes('lunch')) return 'Lunch';
  if (text.includes('entree') || text.includes('main')) return 'Main Courses';
  return 'Dinner';
}

const UNICODE_FRACTIONS: Record<string, number> = {
  '½': 0.5,
  '⅓': 0.33,
  '⅔': 0.67,
  '¼': 0.25,
  '¾': 0.75,
  '⅕': 0.2,
  '⅖': 0.4,
  '⅗': 0.6,
  '⅘': 0.8,
  '⅙': 0.17,
  '⅚': 0.83,
  '⅛': 0.125,
  '⅜': 0.375,
  '⅝': 0.625,
  '⅞': 0.875,
};

function parseQuantityToken(token: string): number | null {
  let clean = token.trim();
  for (const [sym, val] of Object.entries(UNICODE_FRACTIONS)) {
    if (clean.includes(sym)) {
      const prefix = clean.replace(sym, '').trim();
      const whole = prefix ? Number(prefix) : 0;
      if (!Number.isNaN(whole)) return Math.round((whole + val) * 100) / 100;
    }
  }
  if (/^\d+\s+\d+\/\d+$/.test(clean)) {
    const [whole, frac] = clean.split(/\s+/);
    const [num, den] = frac.split('/').map(Number);
    if (den) return Math.round((Number(whole) + num / den) * 100) / 100;
  }
  if (/^\d+\/\d+$/.test(clean)) {
    const [num, den] = clean.split('/').map(Number);
    if (den) return Math.round((num / den) * 100) / 100;
  }
  if (/^\d+(?:\.\d+)?$/.test(clean)) {
    return Number(clean);
  }
  return null;
}

const KNOWN_UNITS = new Set([
  'cup', 'cups', 'c', 'tbsp', 'tablespoon', 'tablespoons', 'tbs',
  'tsp', 'teaspoon', 'teaspoons', 'ml', 'l', 'liter', 'liters',
  'g', 'gram', 'grams', 'kg', 'kilogram', 'kilograms',
  'oz', 'ounce', 'ounces', 'lb', 'lbs', 'pound', 'pounds',
  'clove', 'cloves', 'slice', 'slices', 'piece', 'pieces',
  'pinch', 'bunch', 'bunches', 'can', 'cans', 'package', 'packages', 'sprig', 'sprigs',
]);

function parseIngredientLine(rawLine: string): RecipeIngredient {
  const cleaned = decodeHtmlEntities(rawLine);
  const isOptional = /\b(optional|to garnish|for serving|if desired)\b/i.test(cleaned);

  // Match leading quantity (including mixed numbers or unicode fractions)
  const qtyRegex = /^((?:\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?(?:\s*[½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞])?|[½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞]))\s*(.*)$/;
  const match = qtyRegex.exec(cleaned);

  let quantity = 1;
  let rest = cleaned;
  if (match) {
    const parsedQty = parseQuantityToken(match[1]);
    if (parsedQty !== null) {
      quantity = parsedQty;
      rest = match[2].trim();
    }
  }

  const tokens = rest.split(/\s+/);
  let unit = 'pieces';
  let ingredientName = rest;

  if (tokens.length > 1) {
    const firstWord = tokens[0].toLowerCase().replace(/[.,]/g, '');
    if (KNOWN_UNITS.has(firstWord)) {
      unit = firstWord;
      ingredientName = tokens.slice(1).join(' ');
    }
  }

  ingredientName = ingredientName
    .replace(/^of\s+/i, '')
    .replace(/\(optional\)/gi, '')
    .trim();

  if (!ingredientName) {
    ingredientName = cleaned;
  }

  return {
    ingredientName,
    quantity,
    unit,
    isOptional,
  };
}

function extractImageUrl(rawImage: unknown, baseUrl: string): string {
  let candidate = '';
  if (typeof rawImage === 'string') {
    candidate = rawImage;
  } else if (Array.isArray(rawImage) && rawImage.length > 0) {
    return extractImageUrl(rawImage[0], baseUrl);
  } else if (rawImage && typeof rawImage === 'object') {
    const obj = rawImage as Record<string, unknown>;
    if (typeof obj.url === 'string') candidate = obj.url;
    else if (typeof obj.contentUrl === 'string') candidate = obj.contentUrl;
  }

  if (!candidate) return '';
  try {
    const resolved = new URL(candidate, baseUrl);
    if (resolved.protocol === 'https:' || resolved.protocol === 'http:') {
      return resolved.toString();
    }
  } catch {
    return '';
  }
  return '';
}

function extractInstructions(raw: unknown): RecipeStep[] {
  const steps: string[] = [];

  const visit = (node: unknown) => {
    if (!node) return;
    if (typeof node === 'string') {
      const text = decodeHtmlEntities(node);
      if (text) steps.push(text);
      return;
    }
    if (Array.isArray(node)) {
      for (const item of node) visit(item);
      return;
    }
    if (typeof node === 'object') {
      const obj = node as Record<string, unknown>;
      if (typeof obj.text === 'string') {
        const text = decodeHtmlEntities(obj.text);
        if (text) steps.push(text);
      } else if (Array.isArray(obj.itemListElement)) {
        visit(obj.itemListElement);
      } else if (typeof obj.name === 'string' && !obj.itemListElement) {
        const text = decodeHtmlEntities(obj.name);
        if (text) steps.push(text);
      }
    }
  };

  visit(raw);

  return steps.map((instruction, idx) => ({
    stepNumber: idx + 1,
    instruction,
  }));
}

function findRecipeJsonLd(node: unknown): Record<string, unknown> | null {
  if (!node) return null;
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findRecipeJsonLd(item);
      if (found) return found;
    }
    return null;
  }
  if (typeof node === 'object') {
    const obj = node as Record<string, unknown>;
    const typeVal = obj['@type'];
    const types = Array.isArray(typeVal) ? typeVal : [typeVal];
    if (types.some((t) => typeof t === 'string' && t.toLowerCase() === 'recipe')) {
      return obj;
    }
    if (obj['@graph']) {
      const found = findRecipeJsonLd(obj['@graph']);
      if (found) return found;
    }
  }
  return null;
}

function extractMetaContent(html: string, nameOrProp: string): string {
  const regex = new RegExp(
    `<meta[^>]+(?:property|name)=["']${nameOrProp}["'][^>]+content=["']([^"']+)["'][^>]*>|<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${nameOrProp}["'][^>]*>`,
    'i'
  );
  const match = regex.exec(html);
  return decodeHtmlEntities(match?.[1] || match?.[2] || '');
}

function extractRecipeFromHtml(html: string, sourceUrl: string): ImportedRecipeDraft {
  const jsonLdMatches = [...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];

  let recipeNode: Record<string, unknown> | null = null;
  for (const m of jsonLdMatches) {
    const rawJson = m[1].trim();
    if (!rawJson) continue;
    try {
      const parsed = JSON.parse(rawJson);
      recipeNode = findRecipeJsonLd(parsed);
      if (recipeNode) break;
    } catch {
      // ignore malformed JSON-LD script block
    }
  }

  const warnings: string[] = [];

  if (recipeNode) {
    const title = decodeHtmlEntities(String(recipeNode.name ?? ''));
    const description = decodeHtmlEntities(String(recipeNode.description ?? ''));
    const imageUrl = extractImageUrl(recipeNode.image, sourceUrl);
    const prepTime = parseIsoDurationMinutes(recipeNode.prepTime);
    let cookTime = parseIsoDurationMinutes(recipeNode.cookTime);
    const totalTime = parseIsoDurationMinutes(recipeNode.totalTime);
    if (cookTime === 0 && totalTime > prepTime) {
      cookTime = totalTime - prepTime;
    }
    const servings = parseServings(recipeNode.recipeYield);
    const calories = parseCalories(recipeNode.nutrition);
    const category = mapCategory(recipeNode.recipeCategory);

    const rawIngredients = Array.isArray(recipeNode.recipeIngredient)
      ? recipeNode.recipeIngredient
      : [];
    const ingredients: RecipeIngredient[] = rawIngredients
      .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      .map(parseIngredientLine);

    const steps = extractInstructions(recipeNode.recipeInstructions);

    if (ingredients.length === 0) warnings.push('Ingredients could not be extracted automatically—please review and add them.');
    if (steps.length === 0) warnings.push('Cooking steps could not be extracted automatically—please add them below.');

    return {
      title: title || 'Imported Recipe',
      description,
      imageUrl,
      category,
      difficulty: steps.length > 7 ? 'Medium' : 'Easy',
      prepTime,
      cookTime,
      servings,
      calories,
      sourceUrl,
      ingredients:
        ingredients.length > 0
          ? ingredients
          : [{ ingredientName: '', quantity: 1, unit: 'pieces', isOptional: false }],
      steps:
        steps.length > 0
          ? steps
          : [{ stepNumber: 1, instruction: '' }],
      extractionWarnings: warnings,
    };
  }

  // Fallback: OpenGraph / Title metadata
  const ogTitle = extractMetaContent(html, 'og:title') || extractMetaContent(html, 'twitter:title');
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const title = ogTitle || decodeHtmlEntities(titleMatch?.[1] || '');
  const description =
    extractMetaContent(html, 'og:description') ||
    extractMetaContent(html, 'description');
  const ogImage = extractImageUrl(extractMetaContent(html, 'og:image'), sourceUrl);

  if (!title && !description) {
    throw new Error(
      'No structured recipe data (Schema.org / JSON-LD) was found on this webpage. Please enter the recipe manually.'
    );
  }

  warnings.push(
    'This website did not provide structured Schema.org recipe data. We pre-filled the page title and description—please complete the ingredients and cooking steps.'
  );

  return {
    title: title || 'Imported Recipe',
    description,
    imageUrl: ogImage,
    category: 'Dinner',
    difficulty: 'Medium',
    prepTime: 15,
    cookTime: 25,
    servings: 4,
    calories: null,
    sourceUrl,
    ingredients: [{ ingredientName: '', quantity: 1, unit: 'pieces', isOptional: false }],
    steps: [{ stepNumber: 1, instruction: '' }],
    extractionWarnings: warnings,
  };
}

export function registerImporterRoutes(router: Router): void {
  router.post('/api/recipes/import', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
      if (!rawUrl) {
        res.status(400).json({ error: 'Please paste a recipe URL to import.' });
        return;
      }

      const { html, finalUrl } = await safeFetchHtml(rawUrl);
      const draft = extractRecipeFromHtml(html, finalUrl);

      res.json({ draft });
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : 'Unable to import a recipe from this link. You can still enter the recipe manually.';
      res.status(422).json({ error: message });
    }
  });
}
