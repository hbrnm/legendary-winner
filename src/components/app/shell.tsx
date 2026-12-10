"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { AlertTriangle, BasketIcon, Check, Cloud, CloudOff, HouseIcon, JarIcon, Loader2, PurseIcon, RecipeBookIcon, RefreshCw, Settings } from "@/components/ui/icons";
import { CaptureHost } from "@/components/capture/capture-host";
import { BrandMark } from "@/components/ui/brand-mark";
import { Button } from "@/components/ui/button";
import { CamaraMonogram } from "@/components/brand/camara-monogram";
import { isCloudConfigured } from "@/lib/supabase/client";
import { DEMO_MODE_KEY } from "@/lib/app-mode";
import { useApp } from "./app-provider";
import { createBudget } from "@/lib/services/money";
import { createSavingsGoal } from "@/lib/services/savings";
import { parseMoney } from "@/lib/domain/money";
import { Spinner } from "@/components/ui/misc";
import { useData } from "./hooks";
import { owned } from "@/lib/services/queries";
import { expiringSoon } from "@/lib/domain/pantry";
import { toISODate } from "@/lib/domain/dates";
import { now, nowIso } from "@/lib/clock";
import { notifyExpiring } from "@/lib/notifications";
import { sweepConsumed } from "@/lib/services/kitchen";
import { useToast } from "@/components/ui/toast";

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
  const synced = mode === "demo" || (sync?.last_synced_at != null && sync.last_synced_at >= OPENED_AT);
  useEffect(() => {
    if (!ctx || !synced) return;
    const today = toISODate(now());
    const key = `${ctx.householdId}|${today}`;
    if (sweptFor === key) return;
    sweptFor = key;
    sweepConsumed(ctx, today)
      .then((n) => n > 0 && toast(`Am scos din cămară ${n === 1 ? "un produs" : `${n} produse`}, probabil ${n === 1 ? "consumat" : "consumate"}.`))
      .catch((e) => {
        sweptFor = null;
        console.error(e);
      });
  }, [ctx, synced, toast]);
  return null;
}

const NAV = [
  { href: "/", label: "Acasă", icon: HouseIcon, match: (p: string) => p === "/" },
  { href: "/retete/", label: "Rețete", icon: RecipeBookIcon, match: (p: string) => p.startsWith("/retete") || p.startsWith("/plan") },
  { href: "/camara/", label: "Cămară", icon: JarIcon, match: (p: string) => p.startsWith("/camara") },
  { href: "/cumparaturi/", label: "Listă", icon: BasketIcon, match: (p: string) => p.startsWith("/cumparaturi") },
  { href: "/buget/", label: "Buget", icon: PurseIcon, match: (p: string) => p.startsWith("/buget") },
];

function SyncIndicator() {
  const { mode, sync, syncNow } = useApp();
  if (mode === "demo") return null;
  const state = sync?.state ?? "inactiv";
  const pending = sync?.pending ?? 0;
  const label =
    state === "sincronizare"
      ? "Se sincronizează"
      : state === "offline"
        ? pending > 0
          ? `Offline · ${pending} ${pending === 1 ? "modificare" : "modificări"} în așteptare`
          : "Offline"
        : state === "eroare"
          ? "Sincronizare oprită"
          : pending > 0
            ? `${pending} în așteptare`
            : "Sincronizat";
  const Icon = state === "sincronizare" ? Loader2 : state === "offline" ? CloudOff : state === "eroare" ? AlertTriangle : pending > 0 ? RefreshCw : Cloud;
  return (
    <button
      type="button"
      onClick={() => void syncNow()}
      title={`${label}. Apasă pentru a sincroniza acum.`}
      aria-label={`${label}. Sincronizează acum`}
      className={`inline-flex h-12 items-center gap-1.5 rounded-full px-3 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${state === "offline" ? "bg-warn-soft text-warn" : state === "eroare" ? "bg-accent-soft text-accent" : "bg-surface-2 text-ink-2"}`}
    >
      <span className="relative" aria-hidden="true"><Icon size={20} className={state === "sincronizare" ? "animate-spin" : ""} />{pending === 0 && sync?.last_synced_at && state === "sincronizat" && <Check size={11} className="absolute -bottom-0.5 -right-1 rounded-full bg-surface text-info" strokeWidth={3} />}</span>
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}

function RejectedNotice() {
  const { sync } = useApp();
  if (!sync?.rejected) return null;
  const others = sync.rejected - sync.rejected_photos;
  return (
    <div className="mb-4 space-y-1 rounded-2xl bg-accent-soft px-4 py-3 text-sm text-accent" role="alert">
      {sync.rejected_photos > 0 && <p>Fotografia nu a putut fi salvată. Pune-o din nou.</p>}
      {others > 0 && (
        <p>
          {others === 1 ? "O modificare nu a putut fi salvată" : `${others} modificări nu au putut fi salvate`} pe server și au fost anulate pe acest telefon. Verifică datele și
          refă modificarea, dacă e nevoie.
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
  const [step, setStep] = useState<"mode" | "setup">("mode");
  const [displayName, setDisplayName] = useState("");
  const [householdName, setHouseholdName] = useState("Gospodăria mea");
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

  async function finishLocalSetup() {
    const budget = monthlyBudget.trim() ? parseMoney(monthlyBudget) : null;
    const target = savingsTarget.trim() ? parseMoney(savingsTarget) : null;
    if (monthlyBudget.trim() && (budget == null || budget <= 0)) {
      setError("Introdu un buget lunar valid sau lasă câmpul gol.");
      return;
    }
    if (savingsTarget.trim() && (!savingsName.trim() || target == null || target <= 0)) {
      setError("Pentru obiectivul de economisire, completează numele și o sumă validă.");
      return;
    }
    if (!app.ctx) {
      setError("Datele locale încă se pregătesc. Încearcă din nou.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (displayName.trim()) await app.setLocalDisplayName(displayName);
      if (householdName.trim()) await app.setLocalHouseholdName(householdName);
      if (budget != null) {
        await createBudget(app.ctx, { name: "Buget lunar pentru cumpărături", period: "lunar", scope: { kind: "total" }, amount: budget });
      }
      if (target != null) {
        await createSavingsGoal(app.ctx, { name: savingsName.trim(), target_amount: target, deadline: null });
      }
      window.localStorage.setItem(ONBOARDING_KEY, "1");
      window.localStorage.setItem(DEMO_MODE_KEY, "1");
      window.location.assign("/?demo=1");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Nu am putut salva configurarea.");
      setSaving(false);
    }
  }

  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-bg/95 px-4 py-8">
      <section role="dialog" aria-modal="true" aria-labelledby="onboarding-title" className="my-auto w-full max-w-xl rounded-[28px] border border-line bg-surface p-5 shadow-elevated sm:p-7">
        <div className="mb-5 flex items-center gap-3">
          <BrandMark size={48} />
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand">Cămara</p>
            <h1 id="onboarding-title" className="text-2xl font-semibold tracking-tight">Cum vrei să folosești aplicația?</h1>
          </div>
        </div>
        {step === "setup" ? (
          <form className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); void finishLocalSetup(); }}>
            <div>
              <h2 className="text-xl font-semibold">Configurează gospodăria</h2>
              <p className="mt-1 text-sm text-ink-2">Completează ce dorești. Poți sări peste câmpurile financiare și le poți seta mai târziu.</p>
            </div>
            <label className="flex flex-col gap-1.5 text-sm font-medium">Numele tău
              <input className="min-h-11 rounded-xl border border-line bg-surface px-3 text-base" value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={60} placeholder="Cum să-ți spunem?" />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium">Numele gospodăriei
              <input className="min-h-11 rounded-xl border border-line bg-surface px-3 text-base" value={householdName} onChange={(e) => setHouseholdName(e.target.value)} maxLength={80} />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium">Buget lunar pentru cumpărături (lei, opțional)
              <input className="min-h-11 rounded-xl border border-line bg-surface px-3 text-base" inputMode="decimal" value={monthlyBudget} onChange={(e) => setMonthlyBudget(e.target.value)} placeholder="ex. 2500" />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5 text-sm font-medium">Obiectiv de economisire (opțional)
                <input className="min-h-11 rounded-xl border border-line bg-surface px-3 text-base" value={savingsName} onChange={(e) => setSavingsName(e.target.value)} maxLength={80} placeholder="ex. Vacanță" />
              </label>
              <label className="flex flex-col gap-1.5 text-sm font-medium">Sumă țintă (lei)
                <input className="min-h-11 rounded-xl border border-line bg-surface px-3 text-base" inputMode="decimal" value={savingsTarget} onChange={(e) => setSavingsTarget(e.target.value)} placeholder="ex. 5000" />
              </label>
            </div>
            {error && <p role="alert" className="rounded-xl bg-accent-soft px-3 py-2 text-sm text-accent">{error}</p>}
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button type="button" variant="ghost" disabled={saving} onClick={() => { setMonthlyBudget(""); setSavingsName(""); setSavingsTarget(""); void finishLocalSetup(); }}>Sari peste</Button>
              <Button type="submit" block disabled={saving}>{saving ? "Se salvează…" : "Salvează și continuă"}</Button>
            </div>
          </form>
        ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <article className="rounded-2xl border border-brand/40 bg-brand-soft/40 p-4">
            <h2 className="text-lg font-semibold">LOCAL – Privat</h2>
            <ul className="mt-3 space-y-2 text-sm text-ink-2">
              <li>Rețete salvate</li>
              <li>Liste de cumpărături</li>
              <li>Planificare mese</li>
              <li>Buget</li>
            </ul>
            <p className="mt-4 text-xs leading-relaxed text-ink-2">Fără cont. Datele rămân pe acest dispozitiv.</p>
            <Button block className="mt-4" onClick={() => choose("local")}>Continuă în Local</Button>
          </article>
          <article className="rounded-2xl border border-line bg-surface-2/50 p-4">
            <h2 className="text-lg font-semibold">CLOUD – Conectat</h2>
            <ul className="mt-3 space-y-2 text-sm text-ink-2">
              <li>Toate funcțiile Local</li>
              <li>Rețete online</li>
              <li>Sincronizare între dispozitive</li>
              <li>Gospodărie partajată</li>
              <li>Funcții AI</li>
            </ul>
            <p className="mt-4 text-xs leading-relaxed text-ink-2">Necesită cont și internet pentru sincronizare și funcțiile AI.</p>
            <Button block variant="secondary" className="mt-4" disabled={!isCloudConfigured} onClick={() => choose("cloud")}>
              {isCloudConfigured ? "Alege Cloud" : "Cloud indisponibil momentan"}
            </Button>
          </article>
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
  const pathname = usePathname();
  const router = useRouter();

  const navRef = useRef<HTMLDivElement>(null);
  const [navHidden, setNavHidden] = useState(false);
  const lastScrollY = useRef(0);

  useEffect(() => {
    const onScroll = () => {
      const currentScrollY = window.scrollY;
      if (currentScrollY > lastScrollY.current && currentScrollY > 80) {
        setNavHidden(true);
      } else {
        setNavHidden(false);
      }
      lastScrollY.current = currentScrollY;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    // Cu tot cu parametri: linkul partajat spre /retete/import/ ajunge acolo și după conectare.
    if (app.status === "signed_out") router.replace(`/autentificare/?inapoi=${encodeURIComponent(pathname + window.location.search)}`);
    if (app.status === "no_household" && !pathname.startsWith("/gospodarie")) router.replace("/gospodarie/");
  }, [app.status, pathname, router]);

  if (app.status === "error") {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <p className="font-medium">Aplicația nu a putut porni.</p>
        <p className="mt-2 text-sm text-ink-2">Reîncarcă pagina. Dacă problema continuă, verifică dacă browserul permite stocarea datelor pentru acest site.</p>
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
        Sari la conținutul principal
      </a>
      <nav aria-label="Navigare principală" className="app-sidebar">
        <Link href="/" aria-label="Cămara" className="app-sidebar-brand flex items-center gap-3 text-xl font-semibold tracking-tight rounded-full focus-visible:outline-2 focus-visible:outline-brand">
          <BrandMark />
          <span className="app-sidebar-brand-name">Cămara</span>
        </Link>
        {NAV.map((n) => (
          <Link key={n.href} href={n.href} aria-current={n.match(pathname) ? "page" : undefined}
            className="app-sidebar-link transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
            <n.icon size={24} strokeWidth={n.match(pathname) ? 2 : 1.75} aria-hidden="true" />
            <span>{n.label}</span>
          </Link>
        ))}
        <div className="mt-auto pt-6">
          <Link href="/gospodarie/" aria-current={pathname.startsWith("/gospodarie") ? "page" : undefined}
            className="app-sidebar-link focus-visible:outline-2 focus-visible:outline-brand">
            <Settings size={24} strokeWidth={1.75} aria-hidden="true" />
            <span className="hidden min-[1200px]:inline">Gospodărie și setări</span>
            <span className="min-[1200px]:hidden">Setări</span>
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
                {app.status === "ready" ? new Intl.DateTimeFormat("ro-RO", {weekday:"long", day:"numeric", month:"short"}).format(now()) : "\u00a0"}
              </span>
            </Link>
            <div className="flex items-center gap-2">
              <SyncIndicator />
              <Link
                href="/gospodarie/"
                aria-label="Gospodărie și setări"
                aria-current={pathname.startsWith("/gospodarie") ? "page" : undefined}
                className={`inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full transition-colors duration-150 ease-out focus-visible:outline-2 focus-visible:outline-brand ${pathname.startsWith("/gospodarie") ? "bg-brand-soft text-brand ring-1 ring-brand/40" : "bg-surface-2 text-ink-2 hover:bg-surface-container-high"}`}
              >
                <Settings size={20} strokeWidth={1.75} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </header>
        {app.mode === "demo" && (
          <div className={`mx-auto w-full px-5 min-[600px]:px-6 min-[1200px]:px-8 ${wide ? "max-w-[1200px]" : "max-w-[960px]"}`}>
            <div className="bento-card-tint flex flex-wrap items-center justify-center gap-x-4 gap-y-2 px-4 py-2.5 text-center text-xs text-ink-2">
              <p><span className="font-semibold uppercase tracking-wider text-brand">Mod privat</span>: datele se salvează doar pe acest dispozitiv. Nu ai nevoie de cont și nu se trimit în cloud.</p>

            </div>
          </div>
        )}
        <main id="continut-principal" tabIndex={-1} className={`app-main mx-auto focus:outline-none ${wide ? "app-main-wide" : ""} ${mainClassName}`}>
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
          aria-label="Navigare principală"
          className={`app-mobile-nav fixed z-40 ${navHidden ? "nav-hidden" : ""}`}
        >
          <div className="flex w-full items-center">
            {NAV.map((n) => {
              const active = n.match(pathname);
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  aria-current={active ? "page" : undefined}
                  aria-label={n.label}
                  title={n.label}
                  className={`app-mobile-item relative flex items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${active ? "font-semibold" : ""}`}
                >
                  <span className="app-mobile-indicator" aria-hidden="true"><n.icon size={24} strokeWidth={active ? 2.2 : 1.75} /></span>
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
