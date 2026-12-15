"use client";

import Link from "next/link";
import { useLanguage } from "@/components/app/language-provider";

/** Subnavigație pentru secțiunea Cumpărături (Liste și Istoric). */
export function ShoppingNavigation({ active }: { active: "liste" | "istoric" }) {
  const { locale } = useLanguage();
  const tr = (ro: string, en: string) => (locale === "en" ? en : ro);
  return (
    <nav aria-label={tr("Secțiunile cumpărăturilor", "Shopping sections")} className="recipe-navigation">
      <Link href="/cumparaturi/?toate=1" aria-current={active === "liste" ? "page" : undefined}>{tr("Liste", "Lists")}</Link>
      <Link href="/cumparaturi/istoric/" aria-current={active === "istoric" ? "page" : undefined}>{tr("Istoric", "History")}</Link>
    </nav>
  );
}
