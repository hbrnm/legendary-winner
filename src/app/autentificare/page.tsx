"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { StandalonePage } from "@/components/ui/standalone-page";
import { useRouter, useSearchParams } from "next/navigation";
import { BrandMark } from "@/components/ui/brand-mark";
import { useApp } from "@/components/app/app-provider";
import { Button } from "@/components/ui/button";
import { LabeledInput, Segmented } from "@/components/ui/fields";
import { Card, Spinner, PageTitle } from "@/components/ui/misc";
import { isCloudConfigured, supabase } from "@/lib/supabase/client";
import { useLanguage } from "@/components/app/language-provider";
import { CURRENCIES, type CurrencyCode } from "@/lib/domain/money";

type Mode = "intrare" | "cont" | "resetare" | "parola-noua";

/** Convert Supabase Auth errors into locale-aware, user-safe messages. */
function authMessage(message: string, t: (key: import("@/lib/i18n/messages").MessageKey) => string): string {
  if (/invalid login credentials/i.test(message)) return t("auth.errorCredentials");
  if (/already registered|already exists/i.test(message)) return t("auth.errorExists");
  if (/password should be at least|weak password/i.test(message)) return t("auth.errorWeakPassword");
  if (/email not confirmed/i.test(message)) return t("auth.errorUnconfirmed");
  if (/rate limit|too many/i.test(message)) return t("auth.errorRateLimit");
  if (/fetch|network/i.test(message)) return t("auth.errorNetwork");
  return t("auth.errorGeneric");
}

function AuthScreen() {
  const app = useApp();
  const { locale, setLocale, currency, setCurrency, t } = useLanguage();
  const router = useRouter();
  const params = useSearchParams();
  // Doar o pagină a aplicației: nu „//alt-site.ro” sau „/\alt-site.ro”, pe care browserul le-ar deschide ca alt site.
  const asked = params.get("inapoi") ?? "";
  const back = /^\/(?![/\\])/.test(asked) ? asked : "/";
  const [mode, setMode] = useState<Mode>("intrare");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isCloudConfigured || !app.modeReady || app.mode !== "cloud") return;
    const { data } = supabase().auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setMode("parola-noua");
    });
    return () => data.subscription.unsubscribe();
  }, [app.mode, app.modeReady]);

  useEffect(() => {
    if (mode !== "parola-noua" && (app.status === "ready" || app.status === "no_household")) router.replace(back);
  }, [app.status, back, mode, router]);

  if (!app.modeReady || (isCloudConfigured && app.mode === "demo")) {
    return <StandalonePage centered><Spinner /></StandalonePage>;
  }

  if (!isCloudConfigured) {
    return (
      <StandalonePage centered>
        <Card className="p-6 text-center">
          <PageTitle>{t("auth.demoTitle")}</PageTitle>
          <p className="mt-2 text-ink-2">{t("auth.demoDescription")}</p>
          <Link href="/" className="mt-6 inline-flex min-h-12 items-center justify-center rounded-full bg-brand px-6 font-medium text-brand-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
            {t("auth.openApp")}
          </Link>
          <div className="mt-3">
            <Link href="/planuri/" className="inline-flex min-h-11 items-center px-2 text-sm text-ink-2 underline underline-offset-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-brand rounded">
              {locale === "en" ? "Free & Pro plans" : "Planuri Free și Pro"}
            </Link>
          </div>
          <div className="mt-6 flex flex-col gap-3 border-t border-line pt-5">
          <div>
            <p className="mb-1.5 text-xs font-medium text-ink-2">{t("language.label")}</p>
            <Segmented
              label={t("language.label")}
              value={locale}
              onChange={setLocale}
              options={[
                { value: "ro", label: t("language.ro") },
                { value: "en", label: t("language.en") },
              ]}
            />
          </div>
          <div>
            <p className="mb-1.5 text-xs font-medium text-ink-2">{t("settings.currency")}</p>
            <Segmented<CurrencyCode>
              label={t("settings.currency")}
              value={currency}
              onChange={setCurrency}
              options={CURRENCIES.map((code) => ({ value: code, label: code }))}
            />
          </div>
        </div>
      </Card>
      </StandalonePage>
    );
  }

  async function submit() {
    setError(null);
    setInfo(null);
    if (mode !== "parola-noua" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return setError(t("auth.invalidEmail"));
    if ((mode === "cont" || mode === "parola-noua") && password.length < 8) return setError(t("auth.passwordTooShort"));
    if (mode === "cont" && !name.trim()) return setError(t("auth.nameRequired"));
    setBusy(true);
    try {
      const auth = supabase().auth;
      if (mode === "intrare") {
        const { error: e } = await auth.signInWithPassword({ email: email.trim(), password });
        if (e) throw e;
      } else if (mode === "cont") {
        const { data, error: e } = await auth.signUp({
          email: email.trim(),
          password,
          options: { data: { display_name: name.trim() }, emailRedirectTo: `${window.location.origin}/autentificare/?demo=0&inapoi=${encodeURIComponent(back)}` },
        });
        if (e) throw e;
        if (!data.session) setInfo(t("auth.confirmEmail"));
      } else if (mode === "resetare") {
        const { error: e } = await auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/autentificare/?demo=0` });
        if (e) throw e;
        setInfo(t("auth.resetSent"));
      } else {
        const { error: e } = await auth.updateUser({ password });
        if (e) throw e;
        setInfo(t("auth.passwordChanged"));
        setMode("intrare");
        router.replace("/");
      }
    } catch (e) {
      setError(authMessage(e instanceof Error ? e.message : String(e), t));
    } finally {
      setBusy(false);
    }
  }

  return (
    <StandalonePage centered>
      <Card className="p-6">
        <div className="mb-8 flex flex-col items-center text-center">
          <BrandMark size={72} />
          <PageTitle className="mt-3">Cămara</PageTitle>
          <p className="mt-1 text-sm text-ink-2">{t("auth.tagline")}</p>
        </div>

        {(mode === "intrare" || mode === "cont") && (
          <section aria-label={t("auth.tryWithoutAccount")} className="mb-6 border-b border-line pb-6 text-center">
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- alegerea modului repornește providerul */}
            <a href="/?demo=1" className="flex min-h-14 items-center justify-center rounded-full bg-brand px-6 font-semibold text-brand-ink transition-colors hover:bg-brand-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
              {t("auth.tryWithoutAccount")}
            </a>
            <p className="mt-3 text-xs leading-relaxed text-ink-2">{t("auth.demoDescriptionShort")}</p>
          </section>
        )}
        {(mode === "intrare" || mode === "cont") && (
          <Segmented<Mode>
            label={t("auth.modeLabel")}
            value={mode}
            onChange={(m) => {
              setMode(m);
              setError(null);
            }}
            options={[
              { value: "intrare", label: t("auth.signInTab") },
              { value: "cont", label: t("auth.signUpTab") },
            ]}
          />
        )}
        {mode === "resetare" && <h2 className="text-section-title font-semibold tracking-tight text-on-surface">{t("auth.forgotTitle")}</h2>}
        {mode === "parola-noua" && <h2 className="text-section-title font-semibold tracking-tight text-on-surface">{t("auth.newPasswordTitle")}</h2>}

        <form
          className="mt-5 flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          {mode === "cont" && <LabeledInput label={t("auth.name")} value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" maxLength={60} placeholder={t("auth.namePlaceholder")} />}
          {mode !== "parola-noua" && <LabeledInput label={t("auth.email")} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" />}
          {mode !== "resetare" && (
            <LabeledInput
              label={mode === "parola-noua" ? t("auth.newPassword") : t("auth.password")}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === "intrare" ? "current-password" : "new-password"}
              hint={mode !== "intrare" ? t("auth.passwordHint") : undefined}
            />
          )}
          {error && (
            <p role="alert" className="rounded-2xl bg-accent-soft px-3 py-2 text-sm text-accent">
              {error}
            </p>
          )}
          {info && (
            <p role="status" className="rounded-2xl bg-brand-soft px-3 py-2 text-sm text-brand">
              {info}
            </p>
          )}
          {mode === "cont" && (
            <p className="text-center text-xs text-ink-2">
              {t("auth.termsIntro")}{" "}
              <Link href="/termeni" className="underline underline-offset-2 hover:text-ink">
                {t("auth.terms")}
              </Link>{" "}
              {t("auth.and")}{" "}
              <Link href="/confidentialitate" className="underline underline-offset-2 hover:text-ink">
                {t("auth.privacyPolicy")}
              </Link>
              .
            </p>
          )}
          <Button type="submit" block size="lg" disabled={busy}>
            {mode === "intrare" ? t("auth.submitSignIn") : mode === "cont" ? t("auth.submitSignUp") : mode === "resetare" ? t("auth.sendLink") : t("auth.savePassword")}
          </Button>
        </form>

        {mode === "intrare" && (
          <button type="button" onClick={() => setMode("resetare")} className="mt-4 inline-flex min-h-12 items-center px-2 text-sm text-ink-2 underline underline-offset-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-brand rounded">
            {t("auth.forgotPassword")}
          </button>
        )}
        {mode === "resetare" && (
          <button type="button" onClick={() => setMode("intrare")} className="mt-4 inline-flex min-h-12 items-center px-2 text-sm text-ink-2 underline underline-offset-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-brand rounded">
            {t("auth.backToSignIn")}
          </button>
        )}

        <footer className="mt-8 flex flex-wrap justify-center items-center gap-x-5 gap-y-1 text-xs text-ink-2">
          <Link href="/planuri/" className="inline-flex min-h-12 items-center px-2 hover:underline focus-visible:outline-2 focus-visible:outline-brand rounded">
            {locale === "en" ? "Plans" : "Planuri"}
          </Link>
          <Link href="/confidentialitate/" className="inline-flex min-h-12 items-center px-2 hover:underline focus-visible:outline-2 focus-visible:outline-brand rounded">
            {t("auth.privacy")}
          </Link>
          <Link href="/termeni/" className="inline-flex min-h-12 items-center px-2 hover:underline focus-visible:outline-2 focus-visible:outline-brand rounded">
            {t("auth.termsShort")}
          </Link>
        </footer>
        <div className="mt-6 flex flex-col gap-3 border-t border-line pt-5">
          <div>
            <p className="mb-1.5 text-xs font-medium text-ink-2">{t("language.label")}</p>
            <Segmented
              label={t("language.label")}
              value={locale}
              onChange={setLocale}
              options={[
                { value: "ro", label: t("language.ro") },
                { value: "en", label: t("language.en") },
              ]}
            />
          </div>
          <div>
            <p className="mb-1.5 text-xs font-medium text-ink-2">{t("settings.currency")}</p>
            <Segmented<CurrencyCode>
              label={t("settings.currency")}
              value={currency}
              onChange={setCurrency}
              options={CURRENCIES.map((code) => ({ value: code, label: code }))}
            />
          </div>
        </div>
      </Card>
    </StandalonePage>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<Spinner />}>
      <AuthScreen />
    </Suspense>
  );
}
