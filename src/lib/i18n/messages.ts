export const locales = ["ro", "en"] as const;

export type Locale = (typeof locales)[number];
export type MessageKey = keyof typeof ro;

const ro = {
  "language.name": "Română",
  "language.english": "Engleză",
  "language.ro": "Română",
  "language.en": "English",
  "navigation.home": "Acasă",
  "navigation.recipes": "Rețete",
  "navigation.pantry": "Cămară",
  "navigation.shopping": "Listă",
  "navigation.budget": "Buget",
  "navigation.householdSettings": "Gospodărie și setări",
  "navigation.settings": "Setări",
  "navigation.skipToContent": "Sari la conținutul principal",
  "sync.syncing": "Se sincronizează",
  "sync.offline": "Offline",
  "sync.stopped": "Sincronizare oprită",
  "sync.synced": "Sincronizat",
  "onboarding.title": "Cum vrei să folosești aplicația?",
  "onboarding.local": "LOCAL – Privat",
  "onboarding.cloud": "CLOUD – Conectat",
  "onboarding.continueLocal": "Continuă în Local",
  "onboarding.chooseCloud": "Alege Cloud",
} as const;

const en: Record<keyof typeof ro, string> = {
  "language.name": "English",
  "language.english": "English",
  "language.ro": "Romanian",
  "language.en": "English",
  "navigation.home": "Home",
  "navigation.recipes": "Recipes",
  "navigation.pantry": "Pantry",
  "navigation.shopping": "Shopping list",
  "navigation.budget": "Budget",
  "navigation.householdSettings": "Household & settings",
  "navigation.settings": "Settings",
  "navigation.skipToContent": "Skip to main content",
  "sync.syncing": "Syncing",
  "sync.offline": "Offline",
  "sync.stopped": "Sync paused",
  "sync.synced": "Synced",
  "onboarding.title": "How would you like to use the app?",
  "onboarding.local": "LOCAL – Private",
  "onboarding.cloud": "CLOUD – Connected",
  "onboarding.continueLocal": "Continue locally",
  "onboarding.chooseCloud": "Choose Cloud",
};

export const messages: Record<Locale, Record<MessageKey, string>> = { ro, en };

export function translate(locale: Locale, key: MessageKey): string {
  return messages[locale][key] ?? messages.ro[key] ?? key;
}
