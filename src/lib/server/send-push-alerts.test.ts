import { describe, expect, it } from "vitest";
import { buildExpiryAlerts, secretMatches } from "./send-push-alerts";

describe("alerte push pentru expirări", () => {
  it("grupează produsele pe gospodărie și include ziua curentă și ziua următoare", () => {
    const alerts = buildExpiryAlerts([
      { household_id: "h1", name: "Lapte", expires_on: "2026-12-06" },
      { household_id: "h1", name: "Iaurt", expires_on: "2026-12-07" },
      { household_id: "h1", name: "Unt", expires_on: "2026-12-08" },
      { household_id: "h2", name: "Ouă", expires_on: "2026-12-07" },
      { household_id: "h2", name: "Ouă", expires_on: "2026-12-08" },
      { household_id: "h1", name: "Pâine", expires_on: "2026-12-05" },
    ], "2026-12-06");

    expect(alerts).toEqual([
      {
        householdId: "h1",
        title: "Produse aproape de expirare",
        body: "Lapte, Iaurt expiră în curând.",
        url: "/camara/",
      },
      {
        householdId: "h2",
        title: "Produse aproape de expirare",
        body: "Ouă expiră în curând.",
        url: "/camara/",
      },
    ]);
  });

  it("limitează corpul notificării la primele trei produse", () => {
    const alert = buildExpiryAlerts([
      "Lapte", "Iaurt", "Unt", "Brânză"
     ].map((name) => ({ household_id: "h1", name, expires_on: "2026-12-07" })), "2026-12-06")[0];
    expect(alert.body).toBe("Lapte, Iaurt, Unt și încă 1 produs expiră în curând.");
  });
});

describe("secretMatches", () => {
  it("acceptă doar secretul identic", () => {
    expect(secretMatches("secret-lung", "secret-lung")).toBe(true);
    expect(secretMatches("secret-lung", "secret-scurt")).toBe(false);
    expect(secretMatches("secret-lung", null)).toBe(false);
    expect(secretMatches("", "")).toBe(false);
  });
});
