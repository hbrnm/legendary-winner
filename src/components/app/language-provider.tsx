"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { translate, type Locale, type MessageKey } from "@/lib/i18n/messages";
import {
  CURRENCY_CHANGE_EVENT,
  getActiveCurrency,
  setActiveCurrency,
  type CurrencyCode,
} from "@/lib/domain/money";

const STORAGE_KEY = "camara-language-v1";
const LANGUAGE_CHANGE_EVENT = "camara-language-change";

// English stays hidden until every user-facing screen has complete coverage.
const ENGLISH_ENABLED = false;

interface LanguageContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: MessageKey) => string;
  currency: CurrencyCode;
  setCurrency: (currency: CurrencyCode) => void;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

function readLocale(): Locale {
  try {
    return ENGLISH_ENABLED && window.localStorage.getItem(STORAGE_KEY) === "en" ? "en" : "ro";
  } catch {
    return "ro";
  }
}

function readServerLocale(): Locale {
  return "ro";
}

function subscribeToLocaleChanges(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener(LANGUAGE_CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(LANGUAGE_CHANGE_EVENT, onChange);
  };
}

function readServerCurrency(): CurrencyCode {
  return "RON";
}

function subscribeToCurrencyChanges(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener(CURRENCY_CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CURRENCY_CHANGE_EVENT, onChange);
  };
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const locale = useSyncExternalStore(subscribeToLocaleChanges, readLocale, readServerLocale);
  const currency = useSyncExternalStore(subscribeToCurrencyChanges, getActiveCurrency, readServerCurrency);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    if (!ENGLISH_ENABLED && next !== "ro") return;
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Preferința rămâne neschimbată dacă stocarea locală nu este disponibilă.
    }
    window.dispatchEvent(new Event(LANGUAGE_CHANGE_EVENT));
  }, []);

  const setCurrency = useCallback((next: CurrencyCode) => {
    setActiveCurrency(next);
  }, []);

  const t = useCallback((key: MessageKey) => translate(locale, key), [locale]);
  const value = useMemo(
    () => ({ locale, setLocale, t, currency, setCurrency }),
    [locale, setLocale, t, currency, setCurrency],
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

const DEFAULT_LANGUAGE_CONTEXT: LanguageContextValue = {
  locale: "ro",
  setLocale: () => {},
  t: (key) => translate("ro", key),
  currency: "RON",
  setCurrency: () => {},
};

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext) ?? DEFAULT_LANGUAGE_CONTEXT;
}
