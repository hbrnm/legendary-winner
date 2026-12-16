// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { LanguageProvider, useLanguage } from "./language-provider";

describe("language availability", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("keeps Romanian active while English coverage is incomplete", () => {
    window.localStorage.setItem("camara-language-v1", "en");
    const { result } = renderHook(() => useLanguage(), { wrapper: LanguageProvider });

    expect(result.current.locale).toBe("ro");
    act(() => result.current.setLocale("en"));
    expect(result.current.locale).toBe("ro");
    expect(window.localStorage.getItem("camara-language-v1")).toBe("en");
  });

  it("continues to allow Romanian as the active language", () => {
    const { result } = renderHook(() => useLanguage(), { wrapper: LanguageProvider });

    act(() => result.current.setLocale("ro"));
    expect(result.current.locale).toBe("ro");
    expect(window.localStorage.getItem("camara-language-v1")).toBe("ro");
  });
});
