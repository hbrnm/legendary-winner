"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import type { CamaraDB } from "@/lib/db/database";
import { getMeta, setMeta } from "@/lib/db/database";
import type { AppCtx } from "@/lib/services/context";
import { DEMO_HOUSEHOLD_ID, DEMO_USER_ID, PRIVATE_DATABASE_NAME, ensureDemoHousehold, migrateLegacyDemoDatabase, openDatabase, seedCatalog } from "@/lib/services/bootstrap";
import { isCloudConfigured, supabase } from "@/lib/supabase/client";
import { SyncEngine, serverMissingKey, type SyncStatus } from "@/lib/sync/engine";
import { useLiveQuery } from "dexie-react-hooks";
import { SupabaseFiles, SupabaseRemote } from "@/lib/sync/supabase-remote";
import { browserPhotoCache, clearPhotoCache, type PhotoCache, type RemoteFiles } from "@/lib/sync/files";
import type { Role } from "@/lib/domain/types";
import { deleteAccount as deleteAccountService } from "@/lib/services/household";
import { clearCalorieData } from "@/lib/db/calorie-database";
import { reconcileHouseholds } from "@/lib/sync/membership";
import { resolveAppMode, type AppMode } from "@/lib/app-mode";
import { PrivateVaultGate } from "@/components/app/private-vault-gate";
import { readPrivateVaultRecord } from "@/lib/security/private-vault-service";

export interface HouseholdInfo {
  id: string;
  name: string;
  role: Role;
}

export type AppStatus = "loading" | "signed_out" | "no_household" | "vault_locked" | "ready" | "error";

export interface SignOutResult {
  success: boolean;
  unsynced?: number;
}

/** Numărul total de modificări locale netrimise încă la server (outbox și fotografii) - F04. */
export async function getUnsyncedCount(db: CamaraDB | null): Promise<number> {
  if (!db) return 0;
  try {
    const [outbox, uploads, removals] = await Promise.all([
      db.outbox.count(),
      db.photo_uploads.count(),
      db.photo_removals.count(),
    ]);
    return outbox + uploads + removals;
  } catch {
    return 0;
  }
}

export interface AppState {
  status: AppStatus;
  mode: "demo" | "cloud";
  modeReady: boolean;
  error: string | null;
  userId: string | null;
  email: string | null;
  displayName: string | null;
  households: HouseholdInfo[];
  household: HouseholdInfo | null;
  isAppAdmin: boolean;
  db: CamaraDB | null;
  ctx: AppCtx | null;
  sync: SyncStatus | null;
  /** Fotografiile gospodăriei: Storage și cache (null în modul demonstrativ); `enabled` după ce serverul are tabelul. */
  photos: { files: RemoteFiles | null; cache: PhotoCache | null; enabled: boolean };
  /** Variantele comerciale: în modul demonstrativ mereu, pe producție după ce serverul are tabelul. */
  variantsEnabled: boolean;
  familyBudgetEnabled: boolean;
  switchHousehold: (id: string) => Promise<void>;
  refreshHouseholds: () => Promise<void>;
  setLocalDisplayName: (name: string) => Promise<void>;
  setLocalHouseholdName: (name: string) => Promise<void>;
  syncNow: () => Promise<void>;
  signOut: (options?: { force?: boolean }) => Promise<SignOutResult>;
  deleteAccount: () => Promise<void>;
}

const AppContext = createContext<AppState | null>(null);

/** Datele demonstrative sunt disponibile doar când un test le cere explicit. */
function demoStartsWithExamples(): boolean {
  try {
    return window.localStorage.getItem("camara-demo-exemple") === "1" && window.localStorage.getItem("camara-demo-gol") !== "1";
  } catch {
    return false;
  }
}

export function useApp(): AppState {
  const v = useContext(AppContext);
  if (!v) throw new Error("useApp în afara AppProvider");
  return v;
}

/** Contextul pentru servicii; disponibil doar când gospodăria e încărcată. */
export function useCtx(): AppCtx {
  const { ctx } = useApp();
  if (!ctx) throw new Error("Gospodăria nu e încărcată");
  return ctx;
}

async function loadHouseholds(userId: string, db: CamaraDB): Promise<HouseholdInfo[]> {
  try {
    const { data, error } = await supabase().from("household_members").select("role, households(id, name)").eq("user_id", userId);
    if (error) throw error;
    const list = (data ?? [])
      .map((r) => {
        const h = r.households as unknown as { id: string; name: string } | null;
        return h ? { id: h.id, name: h.name, role: r.role as Role } : null;
      })
      .filter((x): x is HouseholdInfo => x !== null)
      .sort((a, b) => a.name.localeCompare(b.name, "ro"));
    await setMeta(db, "households", list);
    return list;
  } catch {
    // Offline: folosim ce știm de la ultima conexiune.
    return (await getMeta<HouseholdInfo[]>(db, "households")) ?? [];
  }
}

function modeStorage(): Storage | null {
  try { return window.localStorage; } catch { return null; }
}
function browserMode(): AppMode {
  return resolveAppMode(isCloudConfigured, window.location.search, modeStorage(), false);
}
function createModeSnapshot() {
  let selected: AppMode | undefined;
  return () => selected ??= browserMode();
}
// Schimbarea modului repornește pagina; nu comutăm bazele de date în timpul unei editări.
const subscribeMode = () => () => {};
const serverMode = () => null;

export function AppProvider({ children }: { children: ReactNode }) {
  const [modeSnapshot] = useState(createModeSnapshot);
  const mode = useSyncExternalStore<AppMode | null>(subscribeMode, modeSnapshot, serverMode);
  const [status, setStatus] = useState<AppStatus>("loading");
  const [error, setError] = useState<string | null>(null);
  const [user, setUser] = useState<{ id: string; email: string | null; name: string | null } | null>(null);
  const [db, setDb] = useState<CamaraDB | null>(null);
  const [vaultGate, setVaultGate] = useState<{ db: CamaraDB; onComplete: () => Promise<void> } | null>(null);
  const [households, setHouseholds] = useState<HouseholdInfo[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [isAppAdmin, setIsAppAdmin] = useState(false);
  const [sync, setSync] = useState<SyncStatus | null>(null);
  const engineRef = useRef<SyncEngine | null>(null);
  useEffect(() => {
    if (mode) resolveAppMode(isCloudConfigured, window.location.search, modeStorage());
  }, [mode]);
  // Storage și cache doar în browser, în modul cu cont.
  const photoStore = useMemo(
    () => (mode === "cloud" && typeof window !== "undefined" ? { files: new SupabaseFiles(supabase()), cache: browserPhotoCache() } : { files: null, cache: null }),
    [mode],
  );

  // Pornire: modul demonstrativ sau sesiunea Supabase.
  useEffect(() => {
    if (!mode) return;
    let cancelled = false;
    async function startDemo() {
      const d = openDatabase(PRIVATE_DATABASE_NAME);
      const completeStartup = async () => {
        await migrateLegacyDemoDatabase(d);
        await seedCatalog(d);
        await ensureDemoHousehold(d, { example: demoStartsWithExamples() });
        const savedName = await getMeta<string>(d, "display_name");
        if (cancelled) return;
        setDb(d);
        setUser({ id: DEMO_USER_ID, email: null, name: savedName ?? (demoStartsWithExamples() ? "Ana" : null) });
        setHouseholds([{ id: DEMO_HOUSEHOLD_ID, name: (await getMeta<string>(d, "household_name")) ?? "Gospodăria mea", role: "owner" }]);
        setActiveId(DEMO_HOUSEHOLD_ID);
        setIsAppAdmin(true);
        setVaultGate(null);
        setStatus("ready");
      };
      // Instalările noi pornesc direct: datele locale sunt păstrate în IndexedDB
      // fără PIN și fără criptare. Doar instalările vechi cu un seif activ au nevoie
      // de o migrare unică pentru a recupera înregistrările deja criptate.
      const vault = await readPrivateVaultRecord(d);
      if (cancelled) return;
      if (vault) {
        setVaultGate({ db: d, onComplete: completeStartup });
        setStatus("vault_locked");
      } else {
        await completeStartup();
      }
    }

    async function startCloud(userId: string, email: string | null) {
      const d = openDatabase(`camara-${userId}`);
      await seedCatalog(d);
      const list = await loadHouseholds(userId, d);
      await reconcileHouseholds(d, list.map((h) => h.id));
      let preferred = (await getMeta<string>(d, "active_household")) ?? null;
      try {
        const [{ data: prefs }, { data: admin }, { data: profile }] = await Promise.all([
          supabase().from("user_preferences").select("active_household_id").eq("user_id", userId).maybeSingle(),
          supabase().from("app_admins").select("user_id").eq("user_id", userId).maybeSingle(),
          supabase().from("profiles").select("display_name").eq("id", userId).maybeSingle(),
        ]);
        preferred = (prefs?.active_household_id as string | null) ?? preferred;
        await setMeta(d, "is_app_admin", Boolean(admin));
        await setMeta(d, "display_name", profile?.display_name ?? null);
      } catch {
        /* offline */
      }
      if (cancelled) return;
      const active = list.find((h) => h.id === preferred) ?? list[0] ?? null;
      setDb(d);
      setUser({ id: userId, email, name: (await getMeta<string>(d, "display_name")) ?? null });
      setIsAppAdmin(Boolean(await getMeta<boolean>(d, "is_app_admin")));
      setHouseholds(list);
      setActiveId(active?.id ?? null);
      setStatus(active ? "ready" : "no_household");
    }

    if (mode === "demo") {
      startDemo().catch((e) => {
        setError(e instanceof Error ? e.message : String(e));
        setStatus("error");
      });
      return () => {
        cancelled = true;
      };
    }

    const client = supabase();
    // undefined = încă nu știm; null = nimeni autentificat.
    let currentUser: string | null | undefined = undefined;
    const handle = (session: { user: { id: string; email?: string | null } } | null) => {
      const uid = session?.user.id ?? null;
      if (uid === currentUser) return;
      currentUser = uid;
      if (!uid) {
        setDb(null);
        setUser(null);
        setStatus("signed_out");
        return;
      }
      setStatus("loading");
      startCloud(uid, session?.user.email ?? null).catch((e) => {
        setError(e instanceof Error ? e.message : String(e));
        setStatus("error");
      });
    };
    client.auth.getSession().then(({ data }) => handle(data.session));
    const { data: sub } = client.auth.onAuthStateChange((_event, session) => handle(session));
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, [mode]);

  // Sincronizarea: la pornire, la revenirea conexiunii, la revenirea în aplicație, periodic și la notificări în timp real.
  useEffect(() => {
    if (mode !== "cloud" || !db || !activeId) return;
    const engine = new SyncEngine(db, new SupabaseRemote(supabase()), {
      files: photoStore.files ?? undefined,
      cache: photoStore.cache,
      onBeforePull: async () => {
        if (!user) return;
        const list = await loadHouseholds(user.id, db);
        const { revoked } = await reconcileHouseholds(db, list.map((h) => h.id));
        setHouseholds(list);
        if (activeId && revoked.includes(activeId)) {
          const nextActive = list[0]?.id ?? null;
          await setMeta(db, "active_household", nextActive);
          setActiveId(nextActive);
          setStatus(nextActive ? "ready" : "no_household");
        }
      },
    });
    engineRef.current = engine;
    const off = engine.onStatus(setSync);
    let timer: ReturnType<typeof setTimeout> | null = null;
    const soon = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void engine.syncNow(), 400);
    };
    void engine.syncNow();
    const onVisible = () => document.visibilityState === "visible" && soon();
    window.addEventListener("online", soon);
    document.addEventListener("visibilitychange", onVisible);
    const interval = setInterval(soon, 60_000);
    const unsubscribe = new SupabaseRemote(supabase()).subscribe(activeId, soon);
    // Orice scriere locală pornește trimiterea (cu o mică întârziere, ca să grupăm modificările).
    const onLocalWrite = () => soon();
    db.outbox.hook("creating", onLocalWrite);
    return () => {
      off();
      unsubscribe();
      db.outbox.hook("creating").unsubscribe(onLocalWrite);
      window.removeEventListener("online", soon);
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(interval);
      if (timer) clearTimeout(timer);
      engineRef.current = null;
    };
  }, [mode, db, activeId, photoStore, user]);

  // Pe producție, butonul de fotografie apare abia după ce serverul are tabelul (migrația aplicată).
  const photosMissing = useLiveQuery(async () => (db ? ((await getMeta<boolean>(db, serverMissingKey("recipe_photos"))) ?? null) : null), [db]);
  const photos = useMemo(() => ({ ...photoStore, enabled: mode === "demo" || photosMissing === false }), [photoStore, mode, photosMissing]);
  // La fel pentru variante: tabelul și coloanele variant_id vin în aceeași migrație.
  const variantsMissing = useLiveQuery(async () => (db ? ((await getMeta<boolean>(db, serverMissingKey("product_variants"))) ?? null) : null), [db]);
  const variantsEnabled = mode === "demo" || variantsMissing === false;
  const expensesMissing = useLiveQuery(async () => (db ? ((await getMeta<boolean>(db, serverMissingKey("manual_expenses"))) ?? null) : null), [db]);
  const familyBudgetEnabled = mode === "demo" || expensesMissing === false;

  const household = households.find((h) => h.id === activeId) ?? null;

  const ctx = useMemo<AppCtx | null>(
    () => (db && user && household ? { db, householdId: household.id, userId: user.id, sync: mode === "cloud" } : null),
    [db, user, household, mode],
  );

  const refreshHouseholds = useCallback(async () => {
    if (mode !== "cloud" || !db || !user) return;
    const list = await loadHouseholds(user.id, db);
    const { revoked } = await reconcileHouseholds(db, list.map((h) => h.id));
    setHouseholds(list);
    let nextActiveId = activeId;
    if (activeId && revoked.includes(activeId)) {
      nextActiveId = list[0]?.id ?? null;
      await setMeta(db, "active_household", nextActiveId);
    }
    const active = list.find((h) => h.id === nextActiveId) ?? list[0] ?? null;
    setActiveId(active?.id ?? null);
    setStatus(active ? "ready" : "no_household");
    await engineRef.current?.syncNow();
  }, [mode, db, user, activeId]);

  const switchHousehold = useCallback(
    async (id: string) => {
      setActiveId(id);
      setStatus("ready");
      if (db) await setMeta(db, "active_household", id);
      if (mode === "cloud" && user) {
        await supabase().from("user_preferences").upsert({ user_id: user.id, active_household_id: id });
      }
    },
    [db, mode, user],
  );

  const signOut = useCallback(
    async (options?: { force?: boolean }): Promise<SignOutResult> => {
      if (mode !== "cloud") return { success: true };
      const current = db;

      // F04: Dacă utilizatorul nu a forțat ieșirea, încercăm sincronizarea
      // și verificăm dacă există date locale care s-ar pierde ireversibil.
      if (!options?.force) {
        try {
          await engineRef.current?.syncNow();
        } catch {
          // Rețeaua este indisponibilă sau sincronizarea a eșuat
        }
        const unsynced = await getUnsyncedCount(current);
        if (unsynced > 0) {
          return { success: false, unsynced };
        }
      }

      await supabase().auth.signOut();
      // Datele gospodăriei nu rămân pe dispozitiv după deconectare.
      await clearPhotoCache();
      if (current) {
        current.close();
        await current.delete();
      }
      return { success: true };
    },
    [mode, db],
  );

  const deleteAccount = useCallback(async () => {
    if (mode !== "cloud") return;
    const current = db;
    await deleteAccountService();
    try {
      if (user) await clearCalorieData(user.id);
    } finally {
      await supabase().auth.signOut();
      await clearPhotoCache();
      if (current) {
        current.close();
        await current.delete();
      }
      setDb(null);
      setUser(null);
      setStatus("signed_out");
    }
  }, [mode, db, user]);

  const setLocalDisplayName = useCallback(
    async (name: string) => {
      const trimmed = name.trim() || null;
      setUser((prev) => (prev ? { ...prev, name: trimmed } : prev));
      if (db) await setMeta(db, "display_name", trimmed);
    },
    [db],
  );

  const setLocalHouseholdName = useCallback(
    async (name: string) => {
      const trimmed = name.trim();
      if (!trimmed || !db) return;
      await setMeta(db, "household_name", trimmed);
      setHouseholds((current) => current.map((h) => h.id === DEMO_HOUSEHOLD_ID ? { ...h, name: trimmed } : h));
    },
    [db],
  );

  const value: AppState = {
    status,
    mode: mode ?? "cloud",
    modeReady: mode !== null,
    error,
    userId: user?.id ?? null,
    email: user?.email ?? null,
    displayName: user?.name ?? null,
    households,
    household,
    isAppAdmin,
    db,
    ctx,
    sync,
    photos,
    variantsEnabled,
    familyBudgetEnabled,
    switchHousehold,
    refreshHouseholds,
    setLocalDisplayName,
    setLocalHouseholdName,
    syncNow: async () => {
      await engineRef.current?.syncNow();
    },
    signOut,
    deleteAccount,
  };

  return <AppContext.Provider value={value}>{vaultGate ? <PrivateVaultGate db={vaultGate.db} onComplete={vaultGate.onComplete} /> : children}</AppContext.Provider>;
}
