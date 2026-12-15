"use client";

import { StandalonePage } from "@/components/ui/standalone-page";
import { WifiOff } from "@/components/ui/icons";
import { Card, PageTitle } from "@/components/ui/misc";
import { useLanguage } from "@/components/app/language-provider";

/** Pagina arătată când deschizi o pagină nouă fără internet și ea nu e încă salvată pe telefon. */
export default function Offline() {
  const { locale } = useLanguage();
  const tr = (ro: string, en: string) => (locale === "en" ? en : ro);
  return (
    <StandalonePage centered>
      <Card className="flex flex-col items-center p-6 text-center">
        <span className="mb-5 inline-flex h-16 w-16 items-center justify-center rounded-full bg-warn-soft text-warn">
          <WifiOff size={28} />
        </span>
        <PageTitle>{tr("Nu ai conexiune la internet", "No internet connection")}</PageTitle>
        <p className="mt-2 text-ink-2">
          {tr(
            "Listele tale sunt salvate pe telefon. Deschide aplicația de la început și le găsești acolo; modificările se trimit când revine internetul.",
            "Your lists are saved on your device. Open the app from the start to find them there; changes will sync when you're back online.",
          )}
        </p>
        {/* Navigare completă (nu client-side): pornește aplicația din cache. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/" className="mt-6 inline-flex h-12 items-center rounded-full bg-brand px-5 font-medium text-brand-ink">
          {tr("Deschide aplicația", "Open app")}
        </a>
      </Card>
    </StandalonePage>
  );
}
