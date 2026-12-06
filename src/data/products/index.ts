import type { ProductSeed } from "../seed-types";
import { PROASPETE } from "./proaspete";
import { CARNE_LACTATE } from "./carne-lactate";
import { BACANIE } from "./bacanie";
import { ALTELE } from "./altele";
import { MEAL_INGREDIENT_PRODUCTS } from "../recipes";
import { PROTOCOL_ZERO_PRODUCTS } from "./protocol-zero";

const BASE_PRODUCTS: ProductSeed[] = [...PROASPETE, ...CARNE_LACTATE, ...BACANIE, ...ALTELE, ...MEAL_INGREDIENT_PRODUCTS, ...PROTOCOL_ZERO_PRODUCTS];

const PROTOCOL_ZERO_ALIASES: Record<string, string[]> = {
  "ulei-masline": ["EVOO", "ulei de măsline extravirgin"], "paine-neagra": ["secară cu maia", "pâine de secară cu maia"], "orez": ["orez basmati"], "mere": ["mere verzi", "măr verde"], "naut": ["năut fiert", "năut copt"], "linte": ["linte fiartă", "linte roșie"], "ton-conserva": ["ton în suc propriu"], "pastrav": ["file de păstrăv"], "macrou": ["file de macrou"], "file-cod": ["file de cod"], "iaurt-grecesc": ["iaurt grecesc 2%"], "branza-cottage": ["cottage 2%"], "spanac": ["baby spanac"], "seminte-dovleac": ["semințe dovleac"]
};

export const PRODUCT_SEEDS: ProductSeed[] = BASE_PRODUCTS.map((product) => ({ ...product, aliases: [...new Set([...(product.aliases ?? []), ...(PROTOCOL_ZERO_ALIASES[product.id] ?? [])])] }));
