"use client";

import Link from "next/link";
import { useLanguage } from "@/components/app/language-provider";

/** Subnavigație comună pentru secțiunea Buget (Rezumat, Tranzacții, Prețuri). */
export function BudgetNavigation({ active, transactionsHref = "/buget/tranzactii/", summaryHref = "/buget/" }: { active: "rezumat" | "tranzactii" | "preturi"; transactionsHref?: string; summaryHref?: string }) {
  const { locale } = useLanguage();
  const tr = (ro: string, en: string) => (locale === "en" ? en : ro);
  return (
    <nav aria-label={tr("Secțiunile bugetului", "Budget sections")} className="recipe-navigation">
      <Link href={summaryHref} aria-current={active === "rezumat" ? "page" : undefined}>{tr("Rezumat", "Summary")}</Link>
      <Link href={transactionsHref} aria-current={active === "tranzactii" ? "page" : undefined}>{tr("Tranzacții", "Transactions")}</Link>
      <Link href="/buget/preturi/" aria-current={active === "preturi" ? "page" : undefined}>{tr("Prețuri", "Prices")}</Link>
    </nav>
  );
}
