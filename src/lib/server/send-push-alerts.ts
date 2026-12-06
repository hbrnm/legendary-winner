export interface ExpiringPantryItem {
  household_id: string;
  name: string;
  expires_on: string;
}

export interface ExpiryAlert {
  householdId: string;
  title: string;
  body: string;
  url: string;
}

export function buildExpiryAlerts(
  items: ExpiringPantryItem[],
  today: string,
  daysAhead = 1,
): ExpiryAlert[] {
  const end = new Date(`${today}T12:00:00.000Z`);
  end.setUTCDate(end.getUTCDate() + daysAhead);
  const until = end.toISOString().slice(0, 10);
  const grouped = new Map<string, string[]>();

  for (const item of items) {
    if (!item.household_id || !item.name || item.expires_on < today || item.expires_on > until) continue;
    const names = grouped.get(item.household_id) ?? [];
    if (!names.includes(item.name)) names.push(item.name);
    grouped.set(item.household_id, names);
  }

  return [...grouped].map(([householdId, names]) => ({
    householdId,
    title: "Produse aproape de expirare",
    body: names.length === 1
      ? `${names[0]} expiră în curând.`
      : `${names.slice(0, 3).join(", ")}${names.length > 3 ? ` și încă ${names.length - 3} ${names.length - 3 === 1 ? "produs" : "produse"}` : ""} expiră în curând.`,
    url: "/camara/",
  }));
}

/** Comparație fără oprire la primul caracter diferit. */
export function secretMatches(expected: string, received: string | null): boolean {
  if (!received || expected.length === 0 || received.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ received.charCodeAt(i);
  return diff === 0;
}
