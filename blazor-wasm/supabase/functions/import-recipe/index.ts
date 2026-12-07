// Supabase Edge Function: import-recipe
// Extracts Schema.org JSON-LD Recipe data safely for Recipedia Blazor WASM

import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function isPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    return true;
  }
  if (/^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(host)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(host)) return true;
  if (host === "::1" || host.startsWith("fc") || host.startsWith("fd") || host.startsWith("fe80")) {
    return true;
  }
  return false;
}

function parseIsoMinutes(value: unknown): number {
  if (typeof value !== "string") return 0;
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?/i.exec(value.trim());
  if (!m) return 0;
  return Number(m[1] || 0) * 1440 + Number(m[2] || 0) * 60 + Number(m[3] || 0);
}

function findRecipeNode(node: unknown): Record<string, unknown> | null {
  if (!node) return null;
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findRecipeNode(item);
      if (found) return found;
    }
    return null;
  }
  if (typeof node === "object") {
    const obj = node as Record<string, unknown>;
    const t = obj["@type"];
    const types = Array.isArray(t) ? t : [t];
    if (types.some((x) => typeof x === "string" && x.toLowerCase() === "recipe")) {
      return obj;
    }
    if (obj["@graph"]) return findRecipeNode(obj["@graph"]);
  }
  return null;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { url } = await req.json();
    if (!url || typeof url !== "string") {
      return new Response(JSON.stringify({ error: "A valid recipe URL is required." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const parsed = new URL(url.trim());
    if ((parsed.protocol !== "http:" && parsed.protocol !== "https:") || isPrivateHost(parsed.hostname)) {
      return new Response(JSON.stringify({ error: "Unsupported or restricted URL." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const res = await fetch(parsed.toString(), {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; RecipediaImporter/1.0)",
        Accept: "text/html,application/xhtml+xml",
      },
      signal: AbortSignal.timeout(10000),
    });

    if (!res.ok) {
      return new Response(
        JSON.stringify({ error: `Website returned status ${res.status}. You can enter the recipe manually.` }),
        { status: 422, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const html = await res.text();
    const matches = [...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];

    let recipeNode: Record<string, unknown> | null = null;
    for (const m of matches) {
      try {
        recipeNode = findRecipeNode(JSON.parse(m[1]));
        if (recipeNode) break;
      } catch {
        // ignore invalid script block
      }
    }

    if (!recipeNode) {
      return new Response(
        JSON.stringify({ error: "No Schema.org recipe data found on this page. Please enter details manually." }),
        { status: 422, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const imageRaw = recipeNode.image;
    const imageUrl =
      typeof imageRaw === "string"
        ? imageRaw
        : Array.isArray(imageRaw) && typeof imageRaw[0] === "string"
        ? imageRaw[0]
        : typeof (imageRaw as Record<string, unknown>)?.url === "string"
        ? String((imageRaw as Record<string, unknown>).url)
        : "";

    const rawInstructions = Array.isArray(recipeNode.recipeInstructions)
      ? recipeNode.recipeInstructions
      : [];
    const steps: string[] = [];
    for (const item of rawInstructions) {
      if (typeof item === "string") steps.push(item.trim());
      else if (item && typeof item === "object" && typeof (item as Record<string, unknown>).text === "string") {
        steps.push(String((item as Record<string, unknown>).text).trim());
      }
    }

    return new Response(
      JSON.stringify({
        title: String(recipeNode.name ?? "Imported Recipe"),
        description: String(recipeNode.description ?? ""),
        imageUrl,
        prepTime: parseIsoMinutes(recipeNode.prepTime),
        cookTime: parseIsoMinutes(recipeNode.cookTime),
        servings: parseInt(String(recipeNode.recipeYield ?? "4"), 10) || 4,
        category: String(recipeNode.recipeCategory ?? "Dinner"),
        calories: recipeNode.nutrition && typeof (recipeNode.nutrition as Record<string, unknown>).calories === "string"
          ? parseInt(String((recipeNode.nutrition as Record<string, unknown>).calories), 10) || null
          : null,
        sourceUrl: parsed.toString(),
        rawIngredients: Array.isArray(recipeNode.recipeIngredient) ? recipeNode.recipeIngredient : [],
        rawSteps: steps,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : "Failed to import recipe." }),
      { status: 422, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
