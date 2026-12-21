"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { AlertTriangle, ArrowLeft, BasketIcon, Check, Cloud, CloudOff, HouseIcon, JarIcon, Loader2, PurseIcon, RecipeBookIcon, RefreshCw, Settings, ShieldCheck } from "@/components/ui/icons";
import { CaptureHost } from "@/components/capture/capture-host";
import { BrandMark } from "@/components/ui/brand-mark";
import { Button } from "@/components/ui/button";
import { CamaraMonogram } from "@/components/brand/camara-monogram";
import { isCloudConfigured } from "@/lib/supabase/client";
import { DEMO_MODE_KEY } from "@/lib/app-mode";
import { useApp } from "./app-provider";
import { createBudget } from "@/lib/services/money";
import { createSavingsGoal } from "@/lib/services/savings";
import { loadDemoExperience } from "@/lib/services/demo-seed";
import { CURRENCIES, parseMoney, type CurrencyCode } from "@/lib/domain/money";
import { Segmented } from "@/components/ui/fields";
import { Spinner } from "@/components/ui/misc";
import { useData } from "./hooks";
import { owned } from "@/lib/services/queries";
import { expiringSoon } from "@/lib/domain/pantry";
import { toISODate } from "@/lib/domain/dates";
import { now, nowIso } from "@/lib/clock";
import { notifyExpiring } from "@/lib/notifications";
import { sweepConsumed } from "@/lib/services/kitchen";
import { useToast } from "@/components/ui/toast";
import { useLanguage } from "./language-provider";

/** O notificare pe zi (dacă utilizatorul a activat-o) pentru produsele care expiră. */
function ExpiryNotifier() {
  const today = toISODate(now());
  const names = useData(async (ctx) => expiringSoon(await owned(ctx.db, "pantry_items", ctx.householdId), today, 1).map((i) => i.name), [today]);
  useEffect(() => {
    if (names?.length) void notifyExpiring(names, today);
  }, [names, today]);
  return null;
}

/** Pornirea aplicației: ștergerea așteaptă o sincronizare de după ea. */
const OPENED_AT = nowIso();
/** Gospodăria și ziua deja verificate (o dată pe zi, oricâte ecrane se deschid). */
let sweptFor: string | null = null;

/**
 * Scoate din cămară ce se consideră consumat (.tasks/016) și spune câte. Cu
 * cont, doar după o sincronizare reușită în această pornire, ca un telefon
 * rămas offline să nu șteargă un produs prelungit între timp pe alt telefon.
 */
function ConsumedSweeper() {
  const { ctx, mode, sync } = useApp();
  const toast = useToast();
  const { t } = useLanguage();
  const synced = mode === "demo" || (sync?.last_synced_at != null && sync.last_synced_at >= OPENED_AT);
  useEffect(() => {
    if (!ctx || !synced) return;
    const today = toISODate(now());
    const key = `${ctx.householdId}|${today}`;
    if (sweptFor === key) return;
    sweptFor = key;
    sweepConsumed(ctx, today)
      .then((n) => n > 0 && toast(n === 1 ? t("shell.expiredProductToastOne") : t("shell.expiredProductToastMany").replace("{count}", String(n))))
      .catch((e) => {
        sweptFor = null;
        console.error(e);
      });
  }, [ctx, synced, toast, t]);
  return null;
}

const NAV = [
  { href: "/", label: "navigation.home", icon: HouseIcon, match: (p: string) => p === "/" },
  { href: "/retete/", label: "navigation.recipes", icon: RecipeBookIcon, match: (p: string) => p.startsWith("/retete") || p.startsWith("/plan") },
  { href: "/camara/", label: "navigation.pantry", icon: JarIcon, match: (p: string) => p.startsWith("/camara") },
  { href: "/cumparaturi/", label: "navigation.shopping", icon: BasketIcon, match: (p: string) => p.startsWith("/cumparaturi") },
  { href: "/buget/", label: "navigation.budget", icon: PurseIcon, match: (p: string) => p.startsWith("/buget") },
] as const;

function SyncIndicator() {
  const { mode, sync, syncNow } = useApp();
  const { t } = useLanguage();
  if (mode === "demo") return null;
  const state = sync?.state ?? "inactiv";
  const pending = sync?.pending ?? 0;
  const label =
    state === "sincronizare"
      ? t("sync.syncing")
      : state === "offline"
        ? pending > 0
          ? `Offline · ${pending} ${t(pending === 1 ? "sync.pendingOne" : "sync.pendingMany")}`
          : t("sync.offline")
        : state === "eroare"
          ? t("sync.stopped")
          : pending > 0
            ? `${pending} ${t("sync.pending")}`
            : t("sync.synced");
  const Icon = state === "sincronizare" ? Loader2 : state === "offline" ? CloudOff : state === "eroare" ? AlertTriangle : pending > 0 ? RefreshCw : Cloud;
  return (
    <button
      type="button"
      onClick={() => void syncNow()}
      title={`${label}. ${t("sync.syncNowTitle")}`}
      aria-label={`${label}. ${t("sync.syncNowAria")}`}
      className={`inline-flex h-12 items-center gap-1.5 rounded-full px-3 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${state === "offline" ? "bg-warn-soft text-warn" : state === "eroare" ? "bg-accent-soft text-accent" : "bg-surface-2 text-ink-2"}`}
    >
      <span className="relative" aria-hidden="true"><Icon size={20} className={state === "sincronizare" ? "animate-spin" : ""} />{pending === 0 && sync?.last_synced_at && state === "sincronizat" && <Check size={11} className="absolute -bottom-0.5 -right-1 rounded-full bg-surface text-info" strokeWidth={3} />}</span>
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}

function RejectedNotice() {
  const { sync } = useApp();
  const { t } = useLanguage();
  if (!sync?.rejected) return null;
  const others = sync.rejected - sync.rejected_photos;
  return (
    <div className="mb-4 space-y-1 rounded-2xl bg-accent-soft px-4 py-3 text-sm text-accent" role="alert">
      {sync.rejected_photos > 0 && <p>{t("shell.photoRejected")}</p>}
      {others > 0 && (
        <p>
          {others === 1 ? t("shell.changeRejectedOne") : t("shell.changeRejectedMany").replace("{count}", String(others))}
        </p>
      )}
    </div>
  );
}

const ONBOARDING_KEY = "camara-onboarding-complete-v1";
const subscribeOnboarding = () => () => {};
function shouldShowOnboarding(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(ONBOARDING_KEY) !== "1" && window.localStorage.getItem(DEMO_MODE_KEY) === null;
  } catch {
    return false;
  }
}

/** Alegerea modului la prima deschidere; alegerea se păstrează pe dispozitiv. */
function FirstRunOnboarding({ enabled }: { enabled: boolean }) {
  const app = useApp();
  const { locale, currency, setCurrency, t } = useLanguage();
  const tr = (ro: string, en: string) => (locale === "en" ? en : ro);
  const [step, setStep] = useState<"mode" | "setup">("mode");
  const [displayName, setDisplayName] = useState("");
  const [householdName, setHouseholdName] = useState(() => t("onboarding.defaultHouseholdName"));
  const [monthlyBudget, setMonthlyBudget] = useState("");
  const [savingsName, setSavingsName] = useState("");
  const [savingsTarget, setSavingsTarget] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const visible = useSyncExternalStore(subscribeOnboarding, () => enabled && shouldShowOnboarding(), () => false);

  function choose(mode: "local" | "cloud") {
    if (mode === "local") {
      setStep("setup");
      return;
    }
    try {
      window.localStorage.setItem(ONBOARDING_KEY, "1");
      window.localStorage.setItem(DEMO_MODE_KEY, "0");
    } catch {
      // Parametrul URL păstrează alegerea pentru această pornire.
    }
    window.location.assign("/autentificare/?demo=0&inapoi=%2F");
  }

  async function startWithExamples() {
    if (!app.ctx) {
      setError(t("onboarding.localPreparing"));
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await loadDemoExperience(app.ctx.db, app.ctx.householdId, app.ctx.userId);
      window.localStorage.setItem("camara-demo-exemple", "1");
      window.localStorage.setItem(ONBOARDING_KEY, "1");
      window.localStorage.setItem(DEMO_MODE_KEY, "1");
      window.location.assign("/?demo=1");
    } catch (e) {
      setError(e instanceof Error ? e.message : t("onboarding.saveError"));
      setSaving(false);
    }
  }

  async function finishLocalSetup(skipFinancial = false) {
    const budget = !skipFinancial && monthlyBudget.trim() ? parseMoney(monthlyBudget) : null;
    const target = !skipFinancial && savingsTarget.trim() ? parseMoney(savingsTarget) : null;
    if (monthlyBudget.trim() && (budget == null || budget <= 0)) {
      setError(t("onboarding.invalidBudget"));
      return;
    }
    if (savingsTarget.trim() && (!savingsName.trim() || target == null || target <= 0)) {
      setError(t("onboarding.invalidSavings"));
      return;
    }
    if (!app.ctx) {
      setError(t("onboarding.localPreparing"));
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (displayName.trim()) await app.setLocalDisplayName(displayName);
      if (householdName.trim()) await app.setLocalHouseholdName(householdName);
      if (budget != null) {
        await createBudget(app.ctx, { name: tr("Buget lunar pentru cumpărături", "Monthly shopping budget"), period: "lunar", scope: { kind: "total" }, amount: budget });
      }
      if (target != null) {
        await createSavingsGoal(app.ctx, { name: savingsName.trim(), target_amount: target, deadline: null });
      }
      window.localStorage.setItem(ONBOARDING_KEY, "1");
      window.localStorage.setItem(DEMO_MODE_KEY, "1");
      window.location.assign("/?demo=1");
    } catch (e) {
      setError(e instanceof Error ? e.message : t("onboarding.saveError"));
      setSaving(false);
    }
  }

  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-bg px-4 py-5 sm:items-center sm:py-8">
      <section role="dialog" aria-modal="true" aria-labelledby="onboarding-title" className={`w-full rounded-[28px] border border-line bg-surface p-5 shadow-elevated sm:p-6 ${isCloudConfigured && step === "mode" ? "max-w-2xl" : "max-w-md"}`}>
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <BrandMark size={42} />
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand">Cămara</p>
              <h1 id="onboarding-title" className="text-lg font-semibold leading-snug tracking-tight sm:text-xl">
                {step === "setup" ? t("onboarding.setupTitle") : t("onboarding.title")}
              </h1>
            </div>
          </div>
          {step === "setup" && (
            <button
              type="button"
              onClick={() => { setStep("mode"); setError(null); }}
              className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full bg-surface-2 px-3 text-sm font-medium text-ink transition-colors hover:bg-surface-container-high focus-visible:outline-2 focus-visible:outline-brand"
            >
              <ArrowLeft size={16} />
              <span>{tr("Înapoi", "Back")}</span>
            </button>
          )}
        </div>

        {step === "setup" ? (
          <form className="flex flex-col gap-3.5" onSubmit={(event) => { event.preventDefault(); void finishLocalSetup(); }}>
            <p className="text-sm text-ink-2">{t("onboarding.setupDescription")}</p>
            <div className="grid gap-3 rounded-2xl border border-line/70 bg-surface-2/35 p-3.5">
              <label className="flex flex-col gap-1 text-sm font-medium">{t("onboarding.yourName")}
                <input className="min-h-12 rounded-xl border border-line bg-surface px-3.5 text-base focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20" value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={60} placeholder={t("onboarding.yourNamePlaceholder")} />
              </label>
              <label className="flex flex-col gap-1 text-sm font-medium">{t("onboarding.householdName")}
                <input className="min-h-12 rounded-xl border border-line bg-surface px-3.5 text-base focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20" value={householdName} onChange={(e) => setHouseholdName(e.target.value)} maxLength={80} />
              </label>
              <label className="flex flex-col gap-1 text-sm font-medium">
                {locale === "en" ? `Monthly shopping budget (${currency}, optional)` : `Buget lunar pentru cumpărături (${currency}, opțional)`}
                <input className="min-h-12 rounded-xl border border-line bg-surface px-3.5 text-base tabular focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20" inputMode="decimal" value={monthlyBudget} onChange={(e) => setMonthlyBudget(e.target.value)} placeholder={t("onboarding.exampleBudget")} />
              </label>
            </div>
            <details className="rounded-2xl border border-line/70 bg-surface-2/25 px-3.5 py-2.5">
              <summary className="cursor-pointer py-1 text-sm font-medium text-ink-2">{t("onboarding.savingsGoal")}</summary>
              <div className="mt-2.5 grid gap-2.5 pb-1">
                <label className="flex flex-col gap-1 text-sm font-medium">{tr("Denumire obiectiv", "Goal name")}
                  <input className="min-h-11 rounded-xl border border-line bg-surface px-3.5 text-base focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20" value={savingsName} onChange={(e) => setSavingsName(e.target.value)} maxLength={80} placeholder={t("onboarding.exampleSavingsGoal")} />
                </label>
                <label className="flex flex-col gap-1 text-sm font-medium">
                  {locale === "en" ? `Target amount (${currency})` : `Sumă țintă (${currency})`}
                  <input className="min-h-11 rounded-xl border border-line bg-surface px-3.5 text-base tabular focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20" inputMode="decimal" value={savingsTarget} onChange={(e) => setSavingsTarget(e.target.value)} placeholder={t("onboarding.exampleTarget")} />
                </label>
              </div>
            </details>
            {error && <p role="alert" className="rounded-xl bg-accent-soft px-3.5 py-2.5 text-sm text-accent">{error}</p>}
            <div className="flex flex-col gap-2 pt-1">
              <Button type="submit" block disabled={saving}>{saving ? t("onboarding.saving") : t("onboarding.saveContinue")}</Button>
              <Button type="button" variant="ghost" block disabled={saving} onClick={() => void finishLocalSetup(true)}>{t("onboarding.skip")}</Button>
            </div>
          </form>
        ) : (
        <div className="flex flex-col gap-4">
          <div className={`grid gap-3 ${isCloudConfigured ? "sm:grid-cols-2" : ""}`}>
            <article className="flex flex-col rounded-2xl border border-brand/40 bg-brand-soft/30 p-4">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand" aria-hidden>
                  <ShieldCheck size={18} />
                </span>
                <h2 className="text-base font-semibold tracking-tight sm:text-lg">{t("onboarding.local")}</h2>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-ink-2">
                {tr(
                  "Planifică mesele, urmărește lista de cumpărături, cămara și bugetul lunar — simplu, privat și fără internet.",
                  "Plan meals, track your shopping list, pantry, and monthly budget — simple, private, and offline.",
                )}
              </p>
              <ul className="mt-3 space-y-1.5 text-sm text-ink-2">
                {[
                  t("onboarding.shoppingLists"),
                  t("onboarding.mealPlanning"),
                  t("onboarding.localRecipes"),
                  t("onboarding.budgetFeature"),
                ].map((item) => (
                  <li key={item} className="flex items-center gap-2">
                    <Check size={15} className="shrink-0 text-brand" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 border-t border-brand/15 pt-2.5 text-xs leading-relaxed text-ink-2">{t("onboarding.localPrivacy")}</p>
              <Button block className="mt-3" disabled={saving} onClick={() => choose("local")}>{t("onboarding.continueLocal")}</Button>
              <Button block variant="secondary" className="mt-2" disabled={saving} onClick={() => void startWithExamples()}>
                {saving ? t("onboarding.saving") : tr("Explorează cu date de exemplu", "Explore with sample data")}
              </Button>
            </article>

            {isCloudConfigured && (
              <article className="flex flex-col rounded-2xl border border-line bg-surface-2/45 p-4">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-info-soft text-info" aria-hidden>
                    <Cloud size={18} />
                  </span>
                  <h2 className="text-base font-semibold tracking-tight sm:text-lg">{t("onboarding.cloud")}</h2>
                </div>
                <ul className="mt-3 flex-1 space-y-1.5 text-sm text-ink-2">
                  {[
                    t("onboarding.allLocalFeatures"),
                    t("onboarding.cloudRecipes"),
                    t("onboarding.deviceSync"),
                    t("onboarding.sharedHousehold"),
                    t("onboarding.aiFeatures"),
                  ].map((item) => (
                    <li key={item} className="flex items-center gap-2">
                      <Check size={15} className="shrink-0 text-info" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 border-t border-line pt-2.5 text-xs leading-relaxed text-ink-2">{t("onboarding.cloudRequirement")}</p>
                <Button block variant="secondary" className="mt-3" disabled={saving} onClick={() => choose("cloud")}>
                  {t("onboarding.chooseCloud")}
                </Button>
              </article>
            )}
          </div>

          <div className="rounded-2xl border border-line/70 bg-surface-2/40 p-3">
            <p className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-ink-2">
              <PurseIcon size={14} />
              <span>{t("settings.currency")}</span>
            </p>
            <Segmented<CurrencyCode>
              label={t("settings.currency")}
              value={currency}
              onChange={setCurrency}
              options={CURRENCIES.map((code) => ({ value: code, label: code }))}
            />
          </div>
          {error && <p role="alert" className="rounded-xl bg-accent-soft px-3.5 py-2.5 text-sm text-accent">{error}</p>}
        </div>
        )}
      </section>
    </div>
  );
}
/**
 * Cadrul paginilor aplicației: verifică autentificarea și gospodăria, apoi
 * afișează navigația (jos pe telefon, lateral pe ecrane mari).
 */
export function AppShell({ children, wide = false, hideMobileNav = false, captureTarget, mainClassName = "" }: { children: ReactNode; wide?: boolean; hideMobileNav?: boolean; captureTarget?: HTMLElement | null; mainClassName?: string }) {
  const app = useApp();
  const { t, locale } = useLanguage();
  const pathname = usePathname();
  const router = useRouter();

  const navRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Cu tot cu parametri: linkul partajat spre /retete/import/ ajunge acolo și după conectare.
    if (app.status === "signed_out") router.replace(`/autentificare/?inapoi=${encodeURIComponent(pathname + window.location.search)}`);
    if (app.status === "no_household" && !pathname.startsWith("/gospodarie")) router.replace("/gospodarie/");
  }, [app.status, pathname, router]);

  if (app.status === "error") {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <p className="font-medium">{t("shell.startError")}</p>
        <p className="mt-2 text-sm text-ink-2">{t("shell.reloadHelp")}</p>
      </div>
    );
  }
  const ready = app.status === "ready" || (app.status === "no_household" && pathname.startsWith("/gospodarie"));

  return (
    <>
    <FirstRunOnboarding enabled={ready && app.mode === "demo" && pathname === "/"} />
    <div className="app-layout">
      <a
        href="#continut-principal"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-brand focus:px-4 focus:py-2.5 focus:text-sm focus:font-medium focus:text-brand-ink focus:shadow-card focus:outline-none"
      >
        {t("shell.skipToMain")}
      </a>
      <nav aria-label={t("shell.primaryNavigation")} className="app-sidebar">
        <Link href="/" aria-label="Cămara" className="app-sidebar-brand flex items-center gap-3 text-xl font-semibold tracking-tight rounded-full focus-visible:outline-2 focus-visible:outline-brand">
          <BrandMark />
          <span className="app-sidebar-brand-name">Cămara</span>
        </Link>
        {NAV.map((n) => (
          <Link key={n.href} href={n.href} aria-current={n.match(pathname) ? "page" : undefined}
            className="app-sidebar-link transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
            <n.icon size={24} weight={n.match(pathname) ? "bold" : "regular"} aria-hidden="true" />
            <span>{t(n.label)}</span>
          </Link>
        ))}
        <div className="mt-auto pt-6">
          <Link href="/gospodarie/" aria-current={pathname.startsWith("/gospodarie") ? "page" : undefined}
            className="app-sidebar-link focus-visible:outline-2 focus-visible:outline-brand">
            <Settings size={24} strokeWidth={1.75} aria-hidden="true" />
            <span className="hidden min-[1200px]:inline">{t("shell.householdSettings")}</span>
            <span className="min-[1200px]:hidden">{t("navigation.settings")}</span>
          </Link>
        </div>
      </nav>

      <div className="min-w-0 flex-1">
        <header className="app-topbar sticky top-0 z-30">
          <div className={`mx-auto flex h-16 w-full items-center justify-between gap-2 px-5 min-[600px]:px-6 min-[1200px]:px-8 ${wide ? "max-w-[1200px]" : "max-w-[960px]"}`}>
            <Link
              href="/"
              aria-label="Cămara — Acasă"
              className="inline-flex h-12 min-w-0 items-center gap-2 rounded-md focus-visible:outline-2 focus-visible:outline-brand"
            >
              <span data-testid="camara-header-monogram" className="flex size-11 shrink-0 items-center justify-center">
                <CamaraMonogram size={42} />
              </span>
              <span className="truncate text-xs font-medium capitalize text-ink-2">
                {app.status === "ready" ? new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "ro-RO", {weekday:"long", day:"numeric", month:"short"}).format(now()) : "\u00a0"}
              </span>
            </Link>
            <div className="flex items-center gap-2">
              <SyncIndicator />
              <Link
                href="/gospodarie/"
                aria-label={t("shell.householdSettings")}
                aria-current={pathname.startsWith("/gospodarie") ? "page" : undefined}
                className={`inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full transition-colors duration-150 ease-out focus-visible:outline-2 focus-visible:outline-brand ${pathname.startsWith("/gospodarie") ? "bg-brand-soft text-brand ring-1 ring-brand/40" : "bg-surface-2 text-ink-2 hover:bg-surface-container-high"}`}
              >
                <Settings size={20} strokeWidth={1.75} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </header>
        <main id="continut-principal" data-app-ready={ready ? "true" : "false"} tabIndex={-1} className={`app-main mx-auto focus:outline-none ${wide ? "app-main-wide" : ""} ${mainClassName}`}>
          <RejectedNotice />
          {ready ? children : <Spinner />}
          {app.status === "ready" && <ExpiryNotifier />}
          {app.status === "ready" && <ConsumedSweeper />}
        </main>
      </div>

      {app.status === "ready" && <CaptureHost key={`${app.mode}:${app.userId}:${app.ctx?.householdId}`} inlineTarget={captureTarget} />}
      {!hideMobileNav && <div aria-hidden="true" className="app-nav-fade" />}
      {!hideMobileNav && (
        <nav
          ref={navRef}
          aria-label={t("shell.primaryNavigation")}
          className="app-mobile-nav fixed z-40"
        >
          <div className="relative flex w-full items-center">
            {(() => {
              const activeIndex = NAV.findIndex((n) => n.match(pathname));
              return (
                <span
                  aria-hidden="true"
                  className={`app-mobile-glass-pill ${activeIndex < 0 ? "opacity-0" : "opacity-100"}`}
                  style={{
                    width: `${100 / NAV.length}%`,
                    transform: `translate3d(${Math.max(0, activeIndex) * 100}%, 0, 0)`,
                  }}
                />
              );
            })()}
            {NAV.map((n) => {
              const active = n.match(pathname);
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  aria-current={active ? "page" : undefined}
                  aria-label={t(n.label)}
                  title={t(n.label)}
                  className={`app-mobile-item relative z-10 flex items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${active ? "font-semibold" : ""}`}
                >
                  <span className="app-mobile-indicator">
                    <n.icon size={21} weight={active ? "bold" : "regular"} aria-hidden="true" />
                    <span className="app-mobile-label">{t(n.label)}</span>
                  </span>
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </div>
    </>
  );
}
