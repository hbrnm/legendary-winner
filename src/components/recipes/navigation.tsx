import Link from "next/link";

/** Catalogul de rețete, planul meselor și rețetele din cămară. */
export function RecipeNavigation({ active }: { active: "retete" | "plan" | "camara" }) {
  return (
    <nav aria-label="Rețete și plan" className="recipe-navigation">
      <Link href="/retete/" aria-current={active === "retete" ? "page" : undefined}>Colecție</Link>
      <Link href="/plan/" aria-current={active === "plan" ? "page" : undefined}>Plan</Link>
      <Link href="/retete/?pantry=1" aria-current={active === "camara" ? "page" : undefined}>Din cămară</Link>
    </nav>
  );
}
