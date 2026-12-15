"use client";

import Link from "next/link";
import { useLanguage } from "@/components/app/language-provider";

/** Catalogul de rețete, planul meselor și rețetele din cămară. */
export function RecipeNavigation({ active }: { active: "retete" | "plan" | "camara" }) {
  const { locale } = useLanguage();
  const tr = (ro: string, en: string) => (locale === "en" ? en : ro);
  return (
    <nav aria-label={tr("Rețete și plan", "Recipes and plan")} className="recipe-navigation">
      <Link href="/retete/" aria-current={active === "retete" ? "page" : undefined}>{tr("Colecție", "Collection")}</Link>
      <Link href="/plan/" aria-current={active === "plan" ? "page" : undefined}>{tr("Plan", "Plan")}</Link>
      <Link href="/retete/?pantry=1" aria-current={active === "camara" ? "page" : undefined}>{tr("Din cămară", "From pantry")}</Link>
    </nav>
  );
}
