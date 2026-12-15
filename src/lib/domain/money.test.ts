import { describe, expect, it } from "vitest";
import { formatRon, parseMoney, sumMoney } from "./money";

describe("bani", () => {
  it("adună fără erori de virgulă mobilă", () => {
    expect(sumMoney([0.1, 0.2])).toBe(0.3);
    expect(sumMoney([12.99, 7.01, 0.5])).toBe(20.5);
  });

  it("citește sume scrise de om", () => {
    expect(parseMoney("12,50")).toBe(12.5);
    expect(parseMoney("8.9 lei")).toBe(8.9);
    expect(parseMoney("€14.20")).toBe(14.2);
    expect(parseMoney("25,50 EUR")).toBe(25.5);
    expect(parseMoney("$9.99")).toBe(9.99);
    expect(parseMoney("abc")).toBeNull();
    expect(parseMoney("-3")).toBeNull();
    expect(parseMoney("1,234")).toBeNull();
  });

  it("formatează în diferite valute", () => {
    expect(formatRon(12.5, "EUR")).toMatch(/EUR|€/);
    expect(formatRon(12.5, "USD")).toContain("$");
    expect(formatRon(12.5, "GBP")).toContain("£");
    expect(formatRon(12.5, "MDL")).toContain("MDL");
  });
});
