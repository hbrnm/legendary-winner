/**
 * Fallback pentru site-uri care afișează rețeta în liste HTML, fără Schema.org Recipe.
 * Nu extrage text generic din pagină: cere titlu H1 și secțiuni explicite de ingrediente și preparare.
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
  if (/^(ingrediente(le)?|lista de ingrediente|ingredients?)$/.test(heading)) return "ingredients";
  if (/^(modul de preparare|preparare(a)?|instructiuni(le)?|pasi(i)?|instructions?|method|directions?|steps?)$/.test(heading)) return "steps";
  return null;
}

function sectionListItems(html: string, kind: "ingredients" | "steps"): string[] {
  const headings = [...html.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1\s*>/gi)];
  const index = headings.findIndex((heading) => recipeHeadingKind(heading[2]) === kind);
  if (index < 0) return [];
  const heading = headings[index];
  const start = (heading.index ?? 0) + heading[0].length;
  const end = headings[index + 1]?.index ?? html.length;
  const section = html.slice(start, end);
  if (!/<(?:ul|ol)\b/i.test(section)) return [];
  return [...section.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li\s*>/gi)]
    .map((item) => decodeHtmlText(item[1]))
    .filter((item) => item.length > 0 && item.length <= 1500)
    .slice(0, 60);
}

/** Returnează HTML-ul original dacă nu poate identifica sigur o rețetă. */
export function addRecipeJsonLdFallback(html: string): string {
  const content = html.replace(/<(script|style|noscript|svg|nav|footer)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ");
  const name = decodeHtmlText(content.match(/<h1\b[^>]*>([\s\S]*?)<\/h1\s*>/i)?.[1] ?? "");
  if (!name || name.length > 120) return html;
  const ingredients = sectionListItems(content, "ingredients").map((item) => item.slice(0, 200));
  const steps = sectionListItems(content, "steps");
  if (ingredients.length === 0 || steps.length === 0) return html;
  const recipe = {
    "@context": "https://schema.org",
    "@type": "Recipe",
    name,
    recipeIngredient: ingredients,
    recipeInstructions: steps.map((text) => ({ "@type": "HowToStep", text })),
  };
  // Evită închiderea prematură a scriptului dacă textul paginii conține „</script>”.
  const json = JSON.stringify(recipe).replace(/</g, "\\u003c");
  return \`\${html}\n<script type="application/ld+json">\${json}</script>\`;
}

/** Aplică fallback-ul doar paginilor HTML; imaginile și celelalte răspunsuri rămân nemodificate. */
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
