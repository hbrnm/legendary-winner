import { describe, expect, it } from "vitest";
import { addRecipeJsonLdFallback, withHtmlRecipeFallback } from "./html-fallback";

describe("fallback HTML pentru rețete", () => {
  const cosoriHtml = \`
    <html><body>
      <h1>Pui în sos cremos de usturoi la airfryer</h1>
      <h3>INGREDIENTE</h3>
      <ul><li>4 piept de pui</li><li>1 lingură de unt nesărat</li><li>5 căței de usturoi, tocați</li></ul>
      <h3>PREPARARE</h3>
      <ol><li>1. Așezați suportul în coș.</li><li>2. Gătiți puiul la 200°C.</li></ol>
    </body></html>\`;

  it("adaugă Schema.org Recipe doar când găsește titlu, ingrediente și pași", () => {
    const result = addRecipeJsonLdFallback(cosoriHtml);
    expect(result).not.toBe(cosoriHtml);
    const match = result.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    expect(match).toBeTruthy();
    const recipe = JSON.parse(match![1]);
    expect(recipe).toMatchObject({
      "@type": "Recipe",
      name: "Pui în sos cremos de usturoi la airfryer",
      recipeIngredient: ["4 piept de pui", "1 lingură de unt nesărat", "5 căței de usturoi, tocați"],
      recipeInstructions: [{ text: "1. Așezați suportul în coș." }, { text: "2. Gătiți puiul la 200°C." }],
    });
  });

  it("nu modifică pagini fără ambele liste sau fără titlu", () => {
    expect(addRecipeJsonLdFallback("<h1>Despre noi</h1><p>Text obișnuit</p>")).toBe("<h1>Despre noi</h1><p>Text obișnuit</p>");
    expect(addRecipeJsonLdFallback("<h1>Test</h1><h2>Ingrediente</h2><ul><li>1 ou</li></ul>")).toContain("<h1>Test</h1>");
  });

  it("nu modifică răspunsurile non-HTML și păstrează răspunsul original când nu există rețetă", async () => {
    const imageResponse = new Response("image", { headers: { "content-type": "image/webp" } });
    const imageFetch = withHtmlRecipeFallback(async () => imageResponse);
    expect(await imageFetch("https://example.com/image.webp")).toBe(imageResponse);
    const pageResponse = new Response("<h1>Despre noi</h1>", { headers: { "content-type": "text/html" } });
    const pageFetch = withHtmlRecipeFallback(async () => pageResponse);
    expect(await pageFetch("https://example.com/")).toBe(pageResponse);
  });

  it("îmbogățește răspunsul HTML fără să păstreze un Content-Length invalid", async () => {
    const response = new Response(cosoriHtml, { headers: { "content-type": "text/html", "content-length": String(cosoriHtml.length) } });
    const fetcher = withHtmlRecipeFallback(async () => response);
    const enriched = await fetcher("https://cosori.ro/reteta");
    expect(await enriched.text()).toContain('"@type":"Recipe"');
    expect(enriched.headers.has("content-length")).toBe(false);
  });
});
