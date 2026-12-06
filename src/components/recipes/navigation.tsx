import Link from "next/link";

/** Catalogul de rețete, colecția Protocol Zero și planul meselor. */
export function RecipeNavigation({ active }: { active: "retete" | "protocol-zero" | "plan" }) {
  return (
    <nav aria-label="Rețete și plan" className="recipe-navigation">
      <Link href="/retete/" aria-current={active === "retete" ? "page" : undefined}>Colecție</Link>
      <Link href="/retete/protocol-zero/" aria-current={active === "protocol-zero" ? "page" : undefined}>Protocol 0</Link>
      <Link href="/plan/" aria-current={active === "plan" ? "page" : undefined}>Plan</Link>
    </nav>
  );
}
