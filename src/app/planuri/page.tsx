"use client";

import Link from "next/link";
import { ArrowLeft, BasketIcon, Check, ChefHat, PurseIcon } from "@/components/ui/icons";
import { BrandMark } from "@/components/ui/brand-mark";
import { Badge, Card, PageTitle } from "@/components/ui/misc";
import { StandalonePage } from "@/components/ui/standalone-page";
import { useLanguage } from "@/components/app/language-provider";
import { isCloudConfigured } from "@/lib/supabase/client";

export default function PlanuriPage() {
  const { locale } = useLanguage();
  const tr = (ro: string, en: string) => (locale === "en" ? en : ro);

  const steps = [
    {
      icon: <BasketIcon size={20} />,
      title: tr("1. Listă simplă pe raioane", "1. Simple aisle list"),
      text: tr(
        "Scrii „2 kg roșii” ca într-o notiță, se așază singur pe raioane și bifezi rapid la raft.",
        "Type “2 kg tomatoes” like a note, it sorts by aisle automatically, and check items off fast.",
      ),
    },
    {
      icon: <ChefHat size={20} />,
      title: tr("2. Rețete → direct pe listă", "2. Recipes → straight to list"),
      text: tr(
        "Alegi ce vrei să gătești și trimiți pe listă ingredientele necesare dintr-un singur click.",
        "Pick what you want to cook and send the ingredients to your shopping list in one tap.",
      ),
    },
    {
      icon: <PurseIcon size={20} />,
      title: tr("3. Buget simplu din bon", "3. Simple budget from receipt"),
      text: tr(
        "Pui totalul sau poza bonului și vezi imediat pe ce se duc banii luna asta — fără tabele.",
        "Enter the total or snap the receipt and see where the money goes — no spreadsheets.",
      ),
    },
  ];

  const freeFeatures = [
    tr("Listă de cumpărături simplă, grupată pe raioane", "Simple shopping list sorted by aisle"),
    tr("Rețetele tale cu ingredientele trimise pe listă", "Your recipes sent straight to your list"),
    tr("Buget lunar simplu și istoric local", "Simple monthly budget and local history"),
    tr("Cămară și alergii ale familiei (doar opțional)", "Optional pantry and family allergy alerts"),
    tr("Funcționează și offline, fără cont", "Works offline, no account required"),
  ];

  const proFeatures = [
    tr("Sincronizare pe telefoanele familiei și invitații", "Family sync across phones & member invites"),
    tr("Scanare nelimitată de bonuri și prețuri pe magazine", "Unlimited receipt scanning & store price comparison"),
    tr("Plan săptămânal → listă fără dubluri", "Weekly meal plan → duplicate-free list"),
    tr("Copie de siguranță automată pentru gospodărie", "Automatic household cloud backup"),
  ];

  return (
    <StandalonePage wide>
      <div className="mb-6 flex items-center justify-between gap-2">
        <Link
          href="/"
          className="inline-flex min-h-12 items-center gap-1.5 rounded-full px-2 text-sm font-medium text-ink-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          <ArrowLeft size={16} /> {tr("Înapoi în aplicație", "Back to app")}
        </Link>
        <Link
          href="/ghid/"
          className="inline-flex min-h-12 items-center rounded-full px-2 text-sm font-medium text-ink-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          {tr("Ghid", "Guide")}
        </Link>
      </div>

      <header className="mb-8 flex flex-col items-start gap-4">
        <div className="flex items-center gap-3">
          <BrandMark size={44} />
          <Badge tone="brand">{tr("Beta deschis · fără card", "Open beta · no card")}</Badge>
        </div>
        <PageTitle className="max-w-2xl">
          {tr(
            "Listă de cumpărături simplă ca o notiță — plus rețete și buget, fără să ții inventar.",
            "A grocery list as simple as a note — plus recipes and budget, without inventory chores.",
          )}
        </PageTitle>
        <p className="max-w-xl text-base leading-relaxed text-ink-2">
          {tr(
            "Scrii ce îți trebuie în câteva secunde, trimiți ingredientele din rețete pe listă și vezi ușor cât cheltuiești pe lună. Cămara cu expirări rămâne complet opțională.",
            "Jot down what you need in seconds, send recipe ingredients to your list, and easily track monthly spending. Pantry expiry tracking stays completely optional.",
          )}
        </p>
        <div className="flex w-full flex-col gap-2.5 pt-1 sm:w-auto sm:flex-row">
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- alegerea modului repornește providerul */}
          <a
            href="/?demo=1"
            className="inline-flex min-h-12 items-center justify-center rounded-full bg-primary px-6 text-[15px] font-semibold text-on-primary transition-colors hover:bg-brand-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            {tr("Încearcă fără cont", "Try without an account")}
          </a>
          {isCloudConfigured && (
            // eslint-disable-next-line @next/next/no-html-link-for-pages -- alegerea modului repornește providerul
            <a
              href="/autentificare/?demo=0"
              className="inline-flex min-h-12 items-center justify-center rounded-full bg-secondary-container px-6 text-[15px] font-medium text-on-secondary-container transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              {tr("Creează cont gratuit", "Create free account")}
            </a>
          )}
        </div>
      </header>

      <section aria-label={tr("Cum funcționează", "How it works")} className="mb-8 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {steps.map((step) => (
          <Card key={step.title} className="flex flex-col gap-2.5 p-4">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-brand-soft text-brand" aria-hidden>
              {step.icon}
            </span>
            <h2 className="text-[15px] font-semibold text-ink">{step.title}</h2>
            <p className="text-sm leading-relaxed text-ink-2">{step.text}</p>
          </Card>
        ))}
      </section>

      <section aria-labelledby="plans-heading" className="mb-8">
        <div className="mb-4 flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-brand-soft text-brand" aria-hidden>
            <PurseIcon size={16} />
          </span>
          <h2 id="plans-heading" className="text-section-title font-semibold tracking-tight text-on-surface">
            {tr("Planuri simple, per gospodărie", "Simple plans, per household")}
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Card className="flex flex-col gap-4 p-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-ink-2">Free</p>
              <p className="mt-1 text-2xl font-bold tabular text-ink">
                0 {tr("lei", "RON")}
                <span className="text-sm font-normal text-ink-2"> / {tr("lună", "month")}</span>
              </p>
              <p className="mt-1 text-sm text-ink-2">
                {tr("Valoare imediată, fără cont și fără card.", "Immediate value, no account or card needed.")}
              </p>
            </div>
            <ul className="flex-1 space-y-2.5 text-sm text-ink">
              {freeFeatures.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <Check size={16} className="mt-0.5 shrink-0 text-brand" aria-hidden />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- alegerea modului repornește providerul */}
            <a
              href="/?demo=1"
              className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-surface-2 px-5 text-[15px] font-medium text-ink transition hover:bg-surface-container-high focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              {tr("Pornește gratuit", "Start free")}
            </a>
          </Card>

          <Card className="flex flex-col gap-4 border-brand/40 bg-brand-soft/25 p-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-brand">Pro</p>
                <Badge tone="brand">{tr("Gratuit în beta", "Free in beta")}</Badge>
              </div>
              <p className="mt-1 text-2xl font-bold tabular text-ink">
                19–29 {tr("lei", "RON")}
                <span className="text-sm font-normal text-ink-2"> / {tr("lună", "month")}</span>
              </p>
              <p className="mt-1 text-sm text-ink-2">
                {tr(
                  "Sau 149–199 lei/an per gospodărie. Momentan gratuit pentru familiile din beta.",
                  "Or 149–199 RON/year per household. Currently free for beta families.",
                )}
              </p>
            </div>
            <ul className="flex-1 space-y-2.5 text-sm text-ink">
              {proFeatures.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <Check size={16} className="mt-0.5 shrink-0 text-brand" aria-hidden />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- alegerea modului repornește providerul */}
            <a
              href={isCloudConfigured ? "/autentificare/?demo=0" : "/?demo=1"}
              className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-primary px-5 text-[15px] font-semibold text-on-primary transition-colors hover:bg-brand-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              {isCloudConfigured ? tr("Intră în beta gratuit", "Join beta for free") : tr("Încearcă versiunea locală", "Try local version")}
            </a>
          </Card>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-ink-2">
          {tr(
            "Nu cerem card și nu există taxe ascunse. Abonamentul Pro va deveni activ abia după ce primele familii folosesc aplicația și confirmă că le economisește timp și bani.",
            "No card required and no hidden fees. The Pro plan will only open for payment once early families confirm the app saves them time and money.",
          )}
        </p>
      </section>

      <footer className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 border-t border-line pt-4 text-xs text-ink-2">
        <Link href="/ghid/" className="inline-flex min-h-12 items-center px-2 hover:underline focus-visible:outline-2 focus-visible:outline-brand rounded">
          {tr("Ghid", "Guide")}
        </Link>
        <Link href="/confidentialitate/" className="inline-flex min-h-12 items-center px-2 hover:underline focus-visible:outline-2 focus-visible:outline-brand rounded">
          {tr("Confidențialitate", "Privacy")}
        </Link>
        <Link href="/termeni/" className="inline-flex min-h-12 items-center px-2 hover:underline focus-visible:outline-2 focus-visible:outline-brand rounded">
          {tr("Termeni", "Terms")}
        </Link>
      </footer>
    </StandalonePage>
  );
}
