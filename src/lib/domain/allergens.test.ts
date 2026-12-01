import { describe, expect, it } from "vitest";
import { evaluateProductAllergens, evaluateRecipeAllergens } from "./allergens";
import type { FamilyProfile, Product } from "./types";

const PROFILES: Pick<FamilyProfile, "id" | "name" | "allergens">[] = [
  { id: "p1", name: "Maria", allergens: ["lapte"] },
  { id: "p2", name: "Andrei", allergens: ["gluten", "arahide"] },
];

describe("motorul de alergeni ai familiei", () => {
  it("returnează fara_restrictii când niciun membru nu are alergeni", () => {
    const empty = [{ id: "p1", name: "Ana", allergens: [] }];
    expect(evaluateProductAllergens(null, "Iaurt", empty).status).toBe("fara_restrictii");
    expect(evaluateRecipeAllergens([{ product_id: null, name: "Zahăr" }], new Map(), empty).status).toBe("fara_restrictii");
  });

  it("marchează produsul fără legătură în catalog drept neverificat (niciodată compatibil)", () => {
    const res = evaluateProductAllergens(undefined, "Biscuiți de casă", PROFILES);
    expect(res.status).toBe("neverificat");
    expect(res.unverifiedItems).toEqual(["Biscuiți de casă"]);
  });

  it("identifică exact membrul și alergenul la produs", () => {
    const res = evaluateProductAllergens({ allergens: ["lapte", "oua"] }, "Cașcaval", PROFILES);
    expect(res.status).toBe("alergen");
    expect(res.matches).toEqual([{ profileId: "p1", profileName: "Maria", allergen: "lapte" }]);
  });

  it("identifică produs compatibil când datele există și nu au alergenii familiei", () => {
    const res = evaluateProductAllergens({ allergens: ["peste"] }, "Somon", PROFILES);
    expect(res.status).toBe("compatibil");
    expect(res.matches).toEqual([]);
  });

  it("evaluează rețeta cu prioritate pentru alergen, apoi neverificat, apoi compatibil", () => {
    const products = new Map<string, Pick<Product, "allergens">>([
      ["faina", { allergens: ["gluten"] }],
      ["rosii", { allergens: [] }],
    ]);

    const hit = evaluateRecipeAllergens(
      [
        { product_id: "faina", name: "Făină" },
        { product_id: null, name: "Condiment secret" },
      ],
      products,
      PROFILES,
    );
    expect(hit.status).toBe("alergen");
    expect(hit.matches[0]).toEqual({ profileId: "p2", profileName: "Andrei", allergen: "gluten" });

    const unverified = evaluateRecipeAllergens(
      [
        { product_id: "rosii", name: "Roșii" },
        { product_id: null, name: "Condiment secret" },
      ],
      products,
      PROFILES,
    );
    expect(unverified.status).toBe("neverificat");
    expect(unverified.unverifiedItems).toEqual(["Condiment secret"]);

    const safe = evaluateRecipeAllergens([{ product_id: "rosii", name: "Roșii" }], products, PROFILES);
    expect(safe.status).toBe("compatibil");
  });
});
