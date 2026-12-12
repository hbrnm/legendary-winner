import { describe, expect, it } from "vitest";
import { locales, translate } from "./messages";

describe("i18n message catalog", () => {
  it("defines Romanian and English locales", () => {
    expect(locales).toEqual(["ro", "en"]);
  });

  it("provides a translation for every shared shell key", () => {
    const keys = [
      "language.name", "language.english", "language.ro", "language.en",
      "navigation.home", "navigation.recipes", "navigation.pantry", "navigation.shopping",
      "navigation.budget", "navigation.householdSettings", "navigation.settings",
      "navigation.skipToContent", "sync.syncing", "sync.offline", "sync.stopped",
      "sync.synced", "onboarding.title", "onboarding.local", "onboarding.cloud",
      "onboarding.continueLocal", "onboarding.chooseCloud",
      "auth.demoTitle", "auth.demoDescription", "auth.openApp", "auth.tagline", "auth.tryWithoutAccount",
      "auth.demoDescriptionShort", "auth.modeLabel", "auth.signInTab", "auth.signUpTab", "auth.forgotTitle",
      "auth.newPasswordTitle", "auth.name", "auth.namePlaceholder", "auth.email", "auth.password", "auth.newPassword",
      "auth.passwordHint", "auth.termsIntro", "auth.terms", "auth.and", "auth.privacyPolicy",
      "auth.submitSignIn", "auth.submitSignUp", "auth.sendLink", "auth.savePassword", "auth.forgotPassword",
      "auth.backToSignIn", "auth.privacy", "auth.termsShort", "auth.invalidEmail", "auth.passwordTooShort",
      "auth.nameRequired", "auth.confirmEmail", "auth.resetSent", "auth.passwordChanged", "auth.errorCredentials",
      "auth.errorExists", "auth.errorWeakPassword", "auth.errorUnconfirmed", "auth.errorRateLimit",
      "auth.errorNetwork", "auth.errorGeneric",
    ] as const;

    for (const key of keys) {
      expect(translate("ro", key), key).not.toBe("");
      expect(translate("en", key), key).not.toBe("");
    }

    const keysWithDistinctTranslations = [
      "language.name", "language.english", "language.ro",
      "navigation.home", "navigation.recipes", "navigation.pantry", "navigation.shopping",
      "navigation.budget", "navigation.householdSettings", "navigation.settings",
      "navigation.skipToContent", "sync.syncing", "sync.stopped", "sync.synced",
      "onboarding.title", "onboarding.continueLocal", "onboarding.chooseCloud",
      "auth.demoTitle", "auth.demoDescription", "auth.openApp", "auth.tagline", "auth.tryWithoutAccount",
      "auth.demoDescriptionShort", "auth.modeLabel", "auth.signInTab", "auth.signUpTab", "auth.forgotTitle",
      "auth.newPasswordTitle", "auth.name", "auth.namePlaceholder", "auth.email", "auth.password", "auth.newPassword",
      "auth.passwordHint", "auth.termsIntro", "auth.terms", "auth.and", "auth.privacyPolicy",
      "auth.submitSignIn", "auth.submitSignUp", "auth.sendLink", "auth.savePassword", "auth.forgotPassword",
      "auth.backToSignIn", "auth.privacy", "auth.termsShort", "auth.invalidEmail", "auth.passwordTooShort",
      "auth.nameRequired", "auth.confirmEmail", "auth.resetSent", "auth.passwordChanged", "auth.errorCredentials",
      "auth.errorExists", "auth.errorWeakPassword", "auth.errorUnconfirmed", "auth.errorRateLimit",
      "auth.errorNetwork", "auth.errorGeneric",
    ] as const;

    for (const key of keysWithDistinctTranslations) {
      expect(translate("en", key), key).not.toBe(translate("ro", key));
    }
  });
});
