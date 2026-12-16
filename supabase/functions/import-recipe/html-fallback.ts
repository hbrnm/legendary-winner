/**
 * Fallback pentru site-uri fără Schema.org Recipe.
 * Acceptă liste HTML și pași redați ca paragrafe, cu titluri românești/englezești.
 */
function decodeHtmlText(value: string): string {
  return value
    .replace(/<br\s*\/?\s*>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp|ndash|mdash|rsquo|ldquo|rdquo);/gi, (all, code: string) => {
      const key = code.toLowerCase();
      if (key === "amp") return "&";
      if (key === "lt") return "<";
      if (key === "gt") return ">";
      if (key === "quot") return '"';
      if (key === "apos") return "'";
      if (key === "nbsp") return " ";
      if (key === "ndash") return "–";
      if (key === "mdash") return "—";
      if (key === "rsquo") return "’";
      if (key === "ldquo") return "„";
      if (key === "rdquo") return "”";
      const number = key.startsWith("#x") ? parseInt(key.slice(2), 16) : parseInt(key.slice(1), 10);
      try { return Number.isFinite(number) && number > 0 && number <= 0x10ffff ? String.fromCodePoint(number) : all; }
      catch { return all; }
    })
    .replace(/\s+/g, " ")
    .trim();
}

function normalizedHeading(value: string): string {
  return decodeHtmlText(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

function recipeHeadingKind(value: string): "ingredients" | "steps" | null {
  const heading = normalizedHeading(value);
  if (/^(ingrediente(le)?|lista de ingrediente|ingredients?)(?:\s*[-:–].*)?$/.test(heading)) return "ingredients";
  if (/^(mod(ul)?\s+de\s+preparare|preparare(a)?|instructiuni(le)?|pasi(i)?|instructions?|method|directions?|steps?)(?:\s+.*)?$/.test(heading)) return "steps";
  return null;
}


function attribute(tag: string, name: string): string {
  const pattern = new RegExp("(?:^|\\s)" + name + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s>]+))", "i");
  const match = pattern.exec(tag);
  return match?.[1] ?? match?.[2] ?? match?.[3] ?? "";
}

/** Imaginea principală a paginii: Open Graph, apoi Twitter Cards și itemprop. */
function recipeImageFromMetadata(html: string): string | null {
  const tags = [...html.matchAll(/<meta\b[^>]*>/gi)].map((match) => match[0]);
  const priorities = [
    (tag: string) => attribute(tag, "property").toLowerCase() === "og:image",
    (tag: string) => attribute(tag, "property").toLowerCase() === "og:image:secure_url",
    (tag: string) => ["twitter:image", "twitter:image:src"].includes(attribute(tag, "name").toLowerCase()),
    (tag: string) => attribute(tag, "itemprop").toLowerCase() === "image",
  ];
  for (const matches of priorities) {
    for (const tag of tags) {
      if (!matches(tag)) continue;
      const value = decodeHtmlText(attribute(tag, "content"));
      if (value && value.length <= 500) return value;
    }
  }
  return null;
}


type RecipeBlock = { index: number; end: number; level: number };

function findRecipeBlock(html: string, kind: "ingredients" | "steps"): RecipeBlock | null {
  // Savori Urbane renders its recipe-card heading as a div, not h1-h6/p.
  if (kind === "ingredients") {
    const cardHeading = /<div\b(?=[^>]*\bclass=["'][^"']*\bERSIngredientsHeader\b[^"']*["'])[^>]*>([\s\S]*?)<\/div\s*>/i.exec(html);
    if (cardHeading && recipeHeadingKind(cardHeading[1]) === "ingredients") {
      const index = cardHeading.index ?? 0;
      return { index, end: index + cardHeading[0].length, level: 2 };
    }
  }
  const blocks = [...html.matchAll(/<(h([1-6])|p)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi)];
  for (const match of blocks) {
    if (recipeHeadingKind(match[3]) !== kind) continue;
    return {
      index: match.index ?? 0,
      end: (match.index ?? 0) + match[0].length,
      level: match[2] ? Number(match[2]) : 2,
    };
  }
  return null;
}

function sectionHtml(html: string, block: RecipeBlock, kind: "ingredients" | "steps"): string {
  const blocks = [...html.matchAll(/<(h([1-6])|p)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi)];
  const next = blocks.find((match) => {
    const index = match.index ?? 0;
    if (index <= block.index) return false;
    if (kind === "ingredients") return recipeHeadingKind(match[3]) === "steps";
    const level = match[2] ? Number(match[2]) : 2;
    return Boolean(match[2]) && level <= block.level;
  });
  return html.slice(block.end, next?.index ?? html.length);
}

function listItems(section: string): string[] {
  return [...section.matchAll(/<li\b[^>]*>([\s\S]*?)(?=<li\b|<\/(?:ul|ol)\s*>)/gi)]
    .map((item) => decodeHtmlText(item[1]))
    .filter((item) => item.length > 0 && item.length <= 1500)
    .slice(0, 60);
}

function paragraphSteps(section: string): string[] {
  return [...section.matchAll(/<p\b[^>]*>([\s\S]*?)(?=<p\b|<h[1-6]\b|$)/gi)]
    .map((item) => decodeHtmlText(item[1]))
    .filter((item) => item.length >= 12 && item.length <= 1500)
    .slice(0, 60);
}

function sectionItems(html: string, kind: "ingredients" | "steps"): string[] {
  const block = findRecipeBlock(html, kind);
  if (!block) return [];
  const section = sectionHtml(html, block, kind);
  const items = listItems(section);
  if (items.length) return items;
  return kind === "steps" ? paragraphSteps(section) : [];
}

export function addRecipeJsonLdFallback(html: string): string {
  const content = html.replace(/<(script|style|noscript|svg|nav|footer)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ");
  const name = decodeHtmlText(content.match(/<h1\b[^>]*>([\s\S]*?)<\/h1\s*>/i)?.[1] ?? "");
  if (!name || name.length > 120) return html;
  const ingredients = sectionItems(content, "ingredients").map((item) => item.slice(0, 200));
  const steps = sectionItems(content, "steps");
  if (ingredients.length === 0 || steps.length === 0) return html;
  const recipe = {
    "@context": "https://schema.org",
    "@type": "Recipe",
    name,
    ...(recipeImageFromMetadata(html) ? { image: recipeImageFromMetadata(html) } : {}),
    recipeIngredient: ingredients,
    recipeInstructions: steps.map((text) => ({ "@type": "HowToStep", text })),
  };
  const json = JSON.stringify(recipe).replace(/</g, "\\u003c");
  return html + "\n<script type=\"application/ld+json\">" + json + "</script>";
}

export function withHtmlRecipeFallback(fetcher: typeof fetch): typeof fetch {
  return async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const response = await fetcher(input, init);
    if (!response.ok) return response;
    const type = response.headers.get("content-type") ?? "";
    if (type && !/^\s*(text\/html|application\/xhtml\+xml)/i.test(type)) return response;
    const html = await response.clone().text();
    const enriched = addRecipeJsonLdFallback(html);
    if (enriched === html) return response;
    const headers = new Headers(response.headers);
    for (const header of ["content-length", "content-encoding", "content-md5", "content-range", "etag"]) headers.delete(header);
    return new Response(enriched, { status: response.status, statusText: response.statusText, headers });
  };
}
