import { describe, expect, it } from "vitest";
import { addRecipeJsonLdFallback, withHtmlRecipeFallback } from "./html-fallback";

function recipeFrom(html: string) {
  const result = addRecipeJsonLdFallback(html);
  const match = result.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  return match ? JSON.parse(match[1]) : null;
}

describe("fallback HTML pentru rețete", () => {
  const cosoriHtml = "<h1>Pui în sos cremos de usturoi la airfryer</h1>" +
    "<h3>INGREDIENTE</h3><ul><li>4 piept de pui</li><li>1 lingură de unt nesărat</li></ul>" +
    "<h3>PREPARARE</h3><p><strong>1. AȘEZAȚI</strong> suportul în coșul Cosori.</p>" +
    "<p><strong>2. GĂTIȚI</strong> puiul la 200°C.</p><h3></h3>";

  const savoriHtml = "<article><h1>Orez prăjit cu ou și legume în stil asiatic</h1>" +
    "<div class=\"ERSIngredientsHeader ERSHeading\">Ingrediente - savoriurbane.com</div>" +
    "<div class=\"ERSSectionHead\">Pentru omletă</div>" +
    "<ul><li class=\"ingredient\">6 ouă<li class=\"ingredient\">sare<li class=\"ingredient\">1 lingură ulei de floarea soarelui</ul>" +
    "<div class=\"ERSSectionHead\">Pentru orez</div><ul><li class=\"ingredient\">200 g orez cu bob lung<li class=\"ingredient\">1 l apă cu sare</ul>" +
    "<h2><strong>Mod de preparare orez cu ou și legume</strong></h2><h3>Cum se fierbe orezul?</h3>" +
    "<p>Orezul se fierbe în apă cu sare timp de 10 minute.</p>" +
    "<p>Am clătit rapid orezul sub jet de apă rece pentru a opri fierberea.</p>" +
    "<h3>Cum se face omleta?</h3><p>Am spart ouăle într-un castron și le-am bătut cu un tel.</p>" +
    "<p>Am turnat ouăle în wok și am amestecat până am obținut o omletă pufoasă.</p>" +
    "<h2>Servire orez cu ou</h2><p>Serviți imediat.</p></article>";

  it("recunoaște ingrediente în listă și pași în paragrafe (Cosori)", () => {
    const recipe = recipeFrom(cosoriHtml);
    expect(recipe).toMatchObject({
      "@type": "Recipe",
      name: "Pui în sos cremos de usturoi la airfryer",
      recipeIngredient: ["4 piept de pui", "1 lingură de unt nesărat"],
      recipeInstructions: [
        { text: "1. AȘEZAȚI suportul în coșul Cosori." },
        { text: "2. GĂTIȚI puiul la 200°C." },
      ],
    });
  });

  it("preia fotografia principală din Open Graph și acceptă adresa relativă", () => {
    const html = '<meta content="/wp-content/uploads/reteta.webp" property="og:image">' + cosoriHtml;
    expect(recipeFrom(html)).toMatchObject({ image: "/wp-content/uploads/reteta.webp" });
  });

  it("folosește Twitter image dacă pagina nu are og:image", () => {
    const html = '<meta name="twitter:image" content="https://cdn.example.com/reteta.jpg">' + cosoriHtml;
    expect(recipeFrom(html)).toMatchObject({ image: "https://cdn.example.com/reteta.jpg" });
  });

  it("recunoaște liste imbricate și subtitluri de preparare (Savori Urbane)", () => {
    const recipe = recipeFrom(savoriHtml);
    expect(recipe).not.toBeNull();
    expect(recipe.name).toBe("Orez prăjit cu ou și legume în stil asiatic");
    expect(recipe.recipeIngredient).toContain("6 ouă");
    expect(recipe.recipeIngredient).toContain("200 g orez cu bob lung");
    expect(recipe.recipeInstructions.length).toBeGreaterThanOrEqual(3);
  });


  it("reproduce structura HTML reală Savori Urbane, cu liste și paragrafe imbricate", () => {
    const realPageStructure = `<article>
      <h1>Orez prăjit cu ou și legume în stil asiatic</h1>
      <p>Ingrediente - savoriurbane.com</p>
      <p>Pentru omletă</p>
      <ul><li>6 ouă<li>sare<li>1 lingură ulei de floarea soarelui</li></li></li></ul>
      <p>Pentru orez</p>
      <ul><li>200 g orez cu bob lung (cântărit uscat)<li>1 l apă cu 1 linguriță de sare</li></li></ul>
      <h2><strong>Mod de preparare orez cu ou și legume sau fried rice asiatic</strong></h2>
      <h3>Cum se fierbe orezul cu bob lung?</h3>
      <p>Pentru acest orez prăjit cu ou se folosește orez cu bob lung. Acesta se fierbe în apă cu sare.</p>
      <p><p>Deoarece preparatul este orez prăjit a trebuit să-l las la scurs vreo 10 minute.</p>
      <h3>Cum se face omleta pentru orez prăjit?</h3>
      <p>Am spart cele 6 ouă într-un castron și le-am bătut cu un tel.</p>
      <h3>Cum se sotează legumele la wok?</h3>
      <p>Am șters tigaia wok și am pus-o din nou pe foc mediu.</p>
      <h2>Servire orez cu ou prăjit și legume</h2>
      <p>Am mâncat imediat preparatul.</p>
    </article>`;
    const recipe = recipeFrom(realPageStructure);
    expect(recipe).not.toBeNull();
    expect(recipe.name).toBe("Orez prăjit cu ou și legume în stil asiatic");
    expect(recipe.recipeIngredient).toContain("6 ouă");
    expect(recipe.recipeIngredient).toContain("200 g orez cu bob lung (cântărit uscat)");
    expect(recipe.recipeInstructions.length).toBeGreaterThanOrEqual(3);
  });

  it("nu modifică pagini fără titlu, ingrediente sau pași", () => {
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

  it("îmbogățește HTML-ul fără să păstreze un Content-Length invalid", async () => {
    const response = new Response(cosoriHtml, { headers: { "content-type": "text/html", "content-length": String(cosoriHtml.length) } });
    const fetcher = withHtmlRecipeFallback(async () => response);
    const enriched = await fetcher("https://cosori.ro/reteta");
    expect(await enriched.text()).toContain('"@type":"Recipe"');
    expect(enriched.headers.has("content-length")).toBe(false);
  });
});
