"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { calorieDatabase } from "@/lib/db/calorie-database";
import { protocolZeroDatabase } from "@/lib/db/protocol-zero-database";
import {
  BasketIcon,
  Bell,
  Check,
  Copy,
  Crown,
  Download,
  FileText,
  Globe,
  Heart,
  HouseIcon,
  JarIcon,
  LogOut,
  MapPin,
  MealEveningIcon,
  PurseIcon,
  Scale,
  Settings as SettingsIcon,
  Share2,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Upload,
  UserMinus,
  Users,
} from "@/components/ui/icons";
import { InstallApp } from "@/components/app/install-app";
import { FamilyProfilesSection } from "@/components/household/family-profiles-section";
import { AppShell } from "@/components/app/shell";
import { useApp } from "@/components/app/app-provider";
import { useAction, useData } from "@/components/app/hooks";
import { AddMark, Button, IconButton } from "@/components/ui/button";
import { Badge, Card, PageHeader, SectionTitle } from "@/components/ui/misc";
import { ConfirmSheet, Sheet } from "@/components/ui/sheet";
import { LabeledInput, LabeledSelect, Segmented, Toggle } from "@/components/ui/fields";
import { useToast } from "@/components/ui/toast";
import * as hh from "@/lib/services/household";
import { createBudget } from "@/lib/services/money";
import { createSavingsGoal } from "@/lib/services/savings";
import { CURRENCIES, parseMoney, type CurrencyCode } from "@/lib/domain/money";
import { UserError } from "@/lib/services/context";
import { createRetailer, deleteRetailer, updateRetailer } from "@/lib/services/catalog";
import { setPantryOnPurchase } from "@/lib/services/kitchen";
import { decryptHouseholdBackup, exportEncryptedHouseholdBackup, importHouseholdData } from "@/lib/services/backup";
import { owned } from "@/lib/services/queries";
import { getTheme, setTheme, type Theme } from "@/lib/theme";
import { disableExpiryNotifications, enableExpiryNotifications, expiryNotificationsEnabled } from "@/lib/notifications";
import { formatShortDate } from "@/lib/domain/dates";
import type { PantryOnPurchase, Retailer, RetailerKind } from "@/lib/domain/types";
import { useLanguage } from "@/components/app/language-provider";

const ROLE_LABELS = { owner: "settings.roleOwner", admin: "settings.roleAdmin", member: "settings.roleMember" } as const;

/** Prima gospodărie, după înregistrare. */
function CreateHousehold({ first }: { first: boolean }) {
  const { t } = useLanguage();
  const app = useApp();
  const [name, setName] = useState(first ? t("settings.myHousehold") : "");
  const [displayName, setDisplayName] = useState("");
  const [monthlyBudget, setMonthlyBudget] = useState("");
  const [savingsName, setSavingsName] = useState("");
  const [savingsTarget, setSavingsTarget] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
          const budget = monthlyBudget.trim() ? parseMoney(monthlyBudget) : null;
          const target = savingsTarget.trim() ? parseMoney(savingsTarget) : null;
          if (first && monthlyBudget.trim() && (budget == null || budget <= 0)) throw new UserError(t("settings.invalidBudget"));
          if (first && savingsTarget.trim() && (!savingsName.trim() || target == null || target <= 0)) throw new UserError(t("settings.invalidSavings"));
          const id = await hh.createHousehold(name);
          if (first) {
            const db = app.db;
            const userId = app.userId;
            if (!db || !userId) throw new UserError(t("settings.accountPreparing"));
            if (displayName.trim()) {
              await hh.updateDisplayName(userId, displayName);
              await app.setLocalDisplayName(displayName);
            }
            const ctx = { db, householdId: id, userId, sync: true };
            if (budget != null) await createBudget(ctx, { name: t("settings.shoppingBudget"), period: "lunar", scope: { kind: "total" }, amount: budget });
            if (target != null) await createSavingsGoal(ctx, { name: savingsName.trim(), target_amount: target, deadline: null });
          }
          await app.refreshHouseholds();
          await app.switchHousehold(id);
        } catch (err) {
          setError(err instanceof UserError ? err.message : t("settings.createHouseholdError"));
        } finally {
          setBusy(false);
        }
      }}
    >
      <LabeledInput label={t("settings.householdName")} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} error={error} placeholder={t("settings.familyNameExample")} />
      {first && (
        <>
          <LabeledInput label={t("settings.yourNameOptional")} value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={60} placeholder={t("settings.yourNamePrompt")} />
          <LabeledInput label={t("settings.budgetOptional")} inputMode="decimal" value={monthlyBudget} onChange={(e) => setMonthlyBudget(e.target.value)} placeholder="ex. 2500" />
          <div className="grid gap-3 sm:grid-cols-2">
            <LabeledInput label={t("settings.savingsOptional")} value={savingsName} onChange={(e) => setSavingsName(e.target.value)} maxLength={80} placeholder={t("settings.exampleHoliday")} />
            <LabeledInput label={t("settings.targetRON")} inputMode="decimal" value={savingsTarget} onChange={(e) => setSavingsTarget(e.target.value)} placeholder="ex. 5000" />
          </div>
          <p className="text-xs text-ink-2">{t("settings.financialFieldsHint")}</p>
        </>
      )}
      <Button type="submit" disabled={busy}>{t("settings.createHousehold")}</Button>
    </form>
  );
}

function Members() {
  const { t } = useLanguage();
  const app = useApp();
  const toast = useToast();
  const household = app.household!;
  const isAdmin = household.role === "owner" || household.role === "admin";
  const [members, setMembers] = useState<hh.Member[] | null>(null);
  const [invites, setInvites] = useState<hh.Invitation[]>([]);
  const [inviting, setInviting] = useState(false);
  const [inviteRole, setInviteRole] = useState<"member" | "admin">("member");
  const [inviteEmail, setInviteEmail] = useState("");
  const [created, setCreated] = useState<hh.Invitation | null>(null);
  const [selected, setSelected] = useState<hh.Member | null>(null);
  const [offline, setOffline] = useState(false);

  const [reloadKey, setReloadKey] = useState(0);
  const load = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let alive = true;
    Promise.all([hh.listMembers(household.id), isAdmin ? hh.listInvitations(household.id) : Promise.resolve([])])
      .then(([m, i]) => {
        if (!alive) return;
        setMembers(m);
        setInvites(i);
        setOffline(false);
      })
      .catch(() => alive && setOffline(true));
    return () => {
      alive = false;
    };
  }, [household.id, isAdmin, reloadKey]);

  async function act(fn: () => Promise<unknown>, ok?: string) {
    try {
      await fn();
      if (ok) toast(ok);
      load();
    } catch (e) {
      toast(e instanceof UserError ? e.message : t("settings.retry"), { tone: "error" });
    }
  }

  if (offline) return <p className="text-sm text-ink-2">{t("settings.membersOnlyOnline")}</p>;
  if (!members) return <p className="text-sm text-ink-2">{t("settings.loadingMembers")}</p>;

  return (
    <>
      <ul className="app-card divide-y divide-line overflow-hidden">
        {members.map((m) => (
          <li key={m.user_id}>
            <button type="button" disabled={!isAdmin && m.user_id !== app.userId} onClick={() => setSelected(m)} className="flex min-h-14 w-full items-center gap-3 px-4 text-left transition-colors hover:bg-surface-2/60 disabled:cursor-default disabled:hover:bg-transparent">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-brand-soft font-semibold text-brand">{m.display_name.slice(0, 1).toUpperCase()}</span>
              <span className="flex-1 text-[15px] font-medium text-ink">
                {m.display_name}
                {m.user_id === app.userId && <span className="font-normal text-ink-2"> (tu)</span>}
              </span>
              <Badge tone={m.role === "owner" ? "brand" : "neutral"}>
                {m.role === "owner" ? <Crown size={12} /> : m.role === "admin" ? <Shield size={12} /> : null}
                {t(ROLE_LABELS[m.role])}
              </Badge>
            </button>
          </li>
        ))}
      </ul>

      {isAdmin && (
        <>
          <Button className="mt-3" variant="secondary" icon={<AddMark size={18} />} onClick={() => setInviting(true)}>{t("settings.inviteSomeone")}</Button>
          {invites.length > 0 && (
            <div className="mt-3">
              <p className="mb-1 text-sm text-ink-2">{t("settings.pendingInvites")}</p>
              <ul className="app-card divide-y divide-line overflow-hidden">
                {invites.map((i) => (
                  <li key={i.id} className="flex items-center gap-2 px-4 py-2 text-sm">
                    <span className="flex-1">
                      {i.email ?? t("settings.inviteLink")} · {t(ROLE_LABELS[i.role])} · până pe {formatShortDate(i.expires_at.slice(0, 10))}
                    </span>
                    <IconButton
                      label={t("settings.copyLink")}
                      onClick={async () => {
                        try {
                          if (!navigator.clipboard) throw new Error("no clipboard");
                          await navigator.clipboard.writeText(hh.invitationLink(i.token));
                          toast(t("settings.copied"));
                        } catch {
                          toast(t("settings.copyFailed"), { tone: "error" });
                        }
                      }}
                    >
                      <Copy size={16} />
                    </IconButton>
                    <IconButton label={t("settings.revokeInvite")} onClick={() => act(() => hh.revokeInvitation(i.id), t("settings.inviteCancelled"))}>
                      <Trash2 size={16} />
                    </IconButton>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}

      <Sheet
        open={inviting}
        onClose={() => {
          setInviting(false);
          setCreated(null);
        }}
        title={t("settings.inviteHousehold")}
        footer={
          created ? (
            <div className="flex gap-2">
              <Button
                variant="secondary"
                className="flex-1"
                icon={<Copy size={18} />}
                onClick={async () => {
                  try {
                    if (!navigator.clipboard) throw new Error("no clipboard");
                    await navigator.clipboard.writeText(hh.invitationLink(created.token));
                    toast(t("settings.copied"));
                  } catch {
                    toast(t("settings.copyFailed"), { tone: "error" });
                  }
                }}
              >{t("settings.copy")}</Button>
              {typeof navigator !== "undefined" && "share" in navigator && (
                <Button className="flex-1" icon={<Share2 size={18} />} onClick={() => navigator.share({ title: t("settings.appName"), text: `Te invit în gospodăria „${household.name}” din Cămara`, url: hh.invitationLink(created.token) }).catch(() => {})}>{t("settings.send")}</Button>
              )}
            </div>
          ) : (
            <Button
              block
              onClick={() =>
                act(async () => {
                  setCreated(await hh.createInvitation(household.id, inviteRole, inviteEmail || null));
                })
              }
            >{t("settings.createInviteLink")}</Button>
          )
        }
      >
        {created ? (
          <div className="flex flex-col gap-2">
            <p className="text-[15px]">{t("settings.inviteInstructions")}</p>
            <p className="break-all rounded-xl bg-surface-2 p-3 text-xs">{hh.invitationLink(created.token)}</p>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {household.role === "owner" && (
              <Segmented
                label={t("settings.roleLabel")}
                value={inviteRole}
                onChange={setInviteRole}
                options={[
                  { value: "member", label: t("settings.memberRole") },
                  { value: "admin", label: t("settings.adminRole") },
                ]}
              />
            )}
            <LabeledInput
              label={t("settings.emailOptional")}
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              hint={t("settings.emailRestriction")}
            />
            <p className="text-xs text-ink-2">{t("settings.memberPermissions")}</p>
          </div>
        )}
      </Sheet>

      <MemberSheet member={selected} onClose={() => setSelected(null)} onAct={act} />
    </>
  );
}

function MemberSheet({ member, onClose, onAct }: { member: hh.Member | null; onClose: () => void; onAct: (fn: () => Promise<unknown>, ok?: string) => Promise<void> }) {
  const { t } = useLanguage();
  const app = useApp();
  const router = useRouter();
  const household = app.household!;
  const [confirm, setConfirm] = useState<null | "leave" | "remove" | "transfer">(null);
  if (!member) return null;
  const self = member.user_id === app.userId;
  const iAmOwner = household.role === "owner";
  const canRemove = !self && member.role !== "owner" && (iAmOwner || (household.role === "admin" && member.role === "member"));

  return (
    <>
      <Sheet open onClose={onClose} title={member.display_name}>
        <div className="flex flex-col gap-2">
          <p className="mb-2 text-sm text-ink-2">{t(ROLE_LABELS[member.role])}</p>
          {iAmOwner && !self && member.role !== "owner" && (
            <Button variant="secondary" onClick={() => onAct(() => hh.setMemberRole(household.id, member.user_id, member.role === "admin" ? "member" : "admin"), t("settings.roleChanged")).then(onClose)}>
              {member.role === "admin" ? t("settings.makeMember") : t("settings.makeAdmin")}
            </Button>
          )}
          {iAmOwner && !self && (
            <Button variant="secondary" icon={<Crown size={18} />} onClick={() => setConfirm("transfer")}>{t("settings.transferOwnership")}</Button>
          )}
          {canRemove && (
            <Button variant="danger" icon={<UserMinus size={18} />} onClick={() => setConfirm("remove")}>{t("settings.removeFromHousehold")}</Button>
          )}
          {self && member.role !== "owner" && (
            <Button variant="danger" icon={<LogOut size={18} />} onClick={() => setConfirm("leave")}>{t("settings.leaveHousehold")}</Button>
          )}
          {self && member.role === "owner" && <p className="text-sm text-ink-2">{t("settings.ownerCannotLeave")}</p>}
        </div>
      </Sheet>
      <ConfirmSheet
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        title={confirm === "leave" ? t("settings.leaveTitle") : confirm === "remove" ? t("settings.removeMemberTitle").replace("{name}", member.display_name) : t("settings.transferTitle")}
        message={
          confirm === "leave"
            ? t("settings.leaveMessage")
            : confirm === "remove"
              ? t("settings.removeMessage")
              : t("settings.transferMessage").replace("{name}", member.display_name)
        }
        confirmLabel={confirm === "leave" ? t("settings.leave") : confirm === "remove" ? t("settings.remove") : t("settings.transfer")}
        onConfirm={async () => {
          if (confirm === "leave") {
            await onAct(() => hh.removeMember(household.id, member.user_id), t("settings.left"));
            await app.refreshHouseholds();
            router.push("/");
          } else if (confirm === "remove") await onAct(() => hh.removeMember(household.id, member.user_id), t("settings.memberRemoved"));
          else {
            await onAct(() => hh.transferOwnership(household.id, member.user_id), t("settings.transferred"));
            await app.refreshHouseholds();
          }
          onClose();
        }}
      />
    </>
  );
}

function Places() {
  const { t } = useLanguage();
  const { run } = useAction();
  const [editing, setEditing] = useState<Retailer | "nou" | null>(null);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<RetailerKind>("piata");
  const [details, setDetails] = useState("");
  const places = useData(async (ctx) => (await owned(ctx.db, "retailers", ctx.householdId)).sort((a, b) => a.name.localeCompare(b.name, "ro")));
  if (!places) return null;
  const KIND = { piata: t("settings.market"), producator: t("settings.localProducer"), alta: t("settings.otherPlace") } as Record<string, string>;
  return (
    <div className="flex flex-col gap-3">
      {places.length > 0 && (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-surface-2/60">
          {places.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => {
                  setEditing(p);
                  setName(p.name);
                  setKind(p.kind);
                  setDetails(p.details ?? "");
                }}
                className="flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left transition-colors hover:bg-surface-2"
              >
                <MapPin size={18} className="text-ink-2" />
                <span className="flex-1">
                  <span className="block text-[15px] font-medium text-ink">{p.name}</span>
                  {p.details && <span className="block text-xs text-ink-2">{p.details}</span>}
                </span>
                <Badge>{KIND[p.kind] ?? t("settings.store")}</Badge>
              </button>
            </li>
          ))}
        </ul>
      )}
      <Button
        variant="secondary"
        block
        icon={<AddMark size={18} />}
        onClick={() => {
          setEditing("nou");
          setName("");
          setKind("piata");
          setDetails("");
        }}
      >{t("settings.addMarket")}</Button>
      <Sheet
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === "nou" ? t("settings.newShoppingPlace") : t("settings.edit")}
        footer={
          <div className="flex gap-2">
            {editing && editing !== "nou" && (
              <Button
                variant="danger"
                icon={<Trash2 size={18} />}
                aria-label={t("settings.delete")}
                onClick={async () => {
                  await run((ctx) => deleteRetailer(ctx, (editing as Retailer).id));
                  setEditing(null);
                }}
              />
            )}
            <Button
              block
              onClick={async () => {
                const ok = await run(async (ctx) => {
                  if (editing === "nou") await createRetailer(ctx, { name, kind, details: details || null });
                  else await updateRetailer(ctx, (editing as Retailer).id, { name, kind, details: details || null });
                  return true;
                });
                if (ok) setEditing(null);
              }}
            >{t("householdProfiles.save")}</Button>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          <LabeledInput label={t("settings.name")} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder={t("settings.marketExample")} autoFocus />
          <LabeledSelect label={t("settings.type")} value={kind} onChange={(e) => setKind(e.target.value as RetailerKind)}>
            <option value="piata">{t("settings.market")}</option>
            <option value="producator">{t("settings.localProducer")}</option>
            <option value="supermarket">{t("settings.store")}</option>
            <option value="alta">{t("settings.otherPlace")}</option>
          </LabeledSelect>
          <LabeledInput label={t("settings.detailsOptional")} value={details} onChange={(e) => setDetails(e.target.value)} maxLength={300} placeholder={t("settings.stallExample")} />
        </div>
      </Sheet>
    </div>
  );
}

function Settings() {
  const { locale, setLocale, currency, setCurrency, t } = useLanguage();
  const app = useApp();
  const { run } = useAction();
  const toast = useToast();
  // Se afișează doar pe client (AppShell așteaptă încărcarea), deci putem citi direct preferințele locale.
  const [theme, setThemeState] = useState<Theme>(getTheme);
  const [notify, setNotify] = useState(expiryNotificationsEnabled);
  const settings = useData(async (ctx) => (await ctx.db.household_settings.get(ctx.householdId)) ?? null);
  const p0Pref = useLiveQuery(
    () => (app.ctx ? protocolZeroDatabase().preferences.get(app.ctx.userId) : undefined),
    [app.ctx?.userId],
  );
  const calPref = useLiveQuery(
    () => (app.ctx ? calorieDatabase().preferences.get(app.ctx.userId) : undefined),
    [app.ctx?.userId],
  );
  return (
    <div className="flex flex-col gap-3">
      <InstallApp />
      <Card className="flex flex-col gap-4 p-4">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand" aria-hidden>
            <SlidersHorizontal size={16} />
          </span>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-2">{t("settings.sectionDisplay")}</h3>
        </div>
        <div>
          <p className="mb-2 flex items-center gap-1.5 text-sm font-medium text-ink">
            <MealEveningIcon size={16} className="text-ink-2" />
            <span>{t("settings.appearance")}</span>
          </p>
          <Segmented<Theme>
            label={t("settings.appearance")}
            value={theme}
            onChange={(t) => {
              setTheme(t);
              setThemeState(t);
            }}
            options={[
              { value: "sistem", label: t("settings.automatic") },
              { value: "luminos", label: t("settings.light") },
              { value: "intunecat", label: t("settings.dark") },
            ]}
          />
        </div>
        <div>
          <p className="mb-2 flex items-center gap-1.5 text-sm font-medium text-ink">
            <Globe size={16} className="text-ink-2" />
            <span>{t("language.label")}</span>
          </p>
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
          <p className="mb-2 flex items-center gap-1.5 text-sm font-medium text-ink">
            <PurseIcon size={16} className="text-ink-2" />
            <span>{t("settings.currency")}</span>
          </p>
          <Segmented<CurrencyCode>
            label={t("settings.currency")}
            value={currency}
            onChange={setCurrency}
            options={CURRENCIES.map((code) => ({ value: code, label: code }))}
          />
        </div>
      </Card>

      <Card className="flex flex-col gap-4 p-4">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-info-soft text-info" aria-hidden>
            <BasketIcon size={16} />
          </span>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-2">{t("settings.sectionWorkflow")}</h3>
        </div>
        <div>
          <p className="mb-2 flex items-center gap-1.5 text-sm font-medium text-ink">
            <JarIcon size={16} className="text-ink-2" />
            <span>{t("settings.pantryAfterShopping")}</span>
          </p>
          <Segmented<PantryOnPurchase>
            label={t("settings.pantryAfterShoppingLabel")}
            value={settings?.pantry_on_purchase ?? "intreaba"}
            onChange={(v) => void run((ctx) => setPantryOnPurchase(ctx, v))}
            options={[
              { value: "intreaba", label: t("settings.askMe") },
              { value: "mereu", label: t("settings.always") },
              { value: "niciodata", label: t("settings.never") },
            ]}
          />
        </div>
        <div className="border-t border-line pt-4">
          <div className="flex items-start gap-2.5">
            <Bell size={18} className="mt-1 shrink-0 text-ink-2" />
            <div className="min-w-0 flex-1">
              <Toggle
                checked={notify}
                onChange={async (v) => {
                  if (v) {
                    const ok = await enableExpiryNotifications();
                    setNotify(ok);
                    if (!ok) toast(t("settings.expiryBlocked"), { tone: "error" });
                  } else {
                    disableExpiryNotifications();
                    setNotify(false);
                  }
                }}
                label={t("settings.expiryNotice")}
                description={t("settings.expiryDescription")}
              />
            </div>
          </div>
        </div>
      </Card>

      {app.ctx && (
        <Card id="module-settings" className="flex flex-col gap-4 p-4">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sprout-soft text-sprout-ink" aria-hidden>
              <Heart size={16} />
            </span>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-2">{t("settings.sectionModules")}</h3>
          </div>
          <div className="flex items-start gap-2.5">
            <Scale size={18} className="mt-1 shrink-0 text-ink-2" />
            <div className="min-w-0 flex-1">
              <Toggle
                checked={Boolean(calPref)}
                onChange={async (enabled) => {
                  if (!app.ctx) return;
                  const calDb = calorieDatabase();
                  if (enabled) {
                    await calDb.preferences.put({ user_id: app.ctx.userId });
                    toast(t("settings.calorieEnabled"));
                  } else {
                    await calDb.preferences.delete(app.ctx.userId);
                    toast(t("settings.calorieHidden"));
                  }
                }}
                label={t("settings.calorieLabel")}
                description={t("settings.calorieDescription")}
              />
            </div>
          </div>
          <div className="border-t border-line pt-4">
            <div className="flex items-start gap-2.5">
              <Heart size={18} className="mt-1 shrink-0 text-ink-2" />
              <div className="min-w-0 flex-1">
                <Toggle
                  checked={Boolean(p0Pref?.enabled)}
                  onChange={async (enabled) => {
                    if (!app.ctx) return;
                    await protocolZeroDatabase().preferences.put({
                      user_id: app.ctx.userId,
                      enabled,
                      updated_at: new Date().toISOString(),
                    });
                    toast(enabled ? t("settings.protocolEnabled") : t("settings.protocolDisabled"));
                  }}
                  label={t("settings.protocolLabel")}
                  description={t("settings.protocolDescription")}
                />
                {p0Pref?.enabled && (
                  <Link href="/sanatate/" className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-brand hover:underline">{t("settings.openProtocol")}</Link>
                )}
              </div>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}

function HouseholdScreen() {
  const { t } = useLanguage();
  const app = useApp();
  const router = useRouter();
  const toast = useToast();
  const [renaming, setRenaming] = useState(false);
  const [newName, setNewName] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [confirmName, setConfirmName] = useState("");
  const [creatingAnother, setCreatingAnother] = useState(false);
  const [profileName, setProfileName] = useState(app.displayName ?? "");
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [confirmDeleteText, setConfirmDeleteText] = useState("");
  const [busyAccount, setBusyAccount] = useState(false);
  const [unsyncedCount, setUnsyncedCount] = useState<number | null>(null);

  async function handleSignOut(force = false) {
    const res = await app.signOut({ force });
    if (res && !res.success && res.unsynced) {
      setUnsyncedCount(res.unsynced);
    }
  }

  const unsyncedSheet = (
    <ConfirmSheet
      open={unsyncedCount !== null}
      onClose={() => setUnsyncedCount(null)}
      onConfirm={() => {
        setUnsyncedCount(null);
        void handleSignOut(true);
      }}
      title={t("settings.unsyncedTitle")}
      confirmLabel={t("settings.signOutAnyway")}
      message={
        <div className="flex flex-col gap-2">
          <p>
            {unsyncedCount === 1 ? t("settings.unsyncedOne") : t("settings.unsyncedMany").replace("{count}", String(unsyncedCount ?? 0))}
          </p>
          <p>{t("settings.unsyncedWarning")}</p>
        </div>
      }
    />
  );

  const accountDeleteSheet = (
    <Sheet
      open={deletingAccount}
      onClose={() => {
        setDeletingAccount(false);
        setConfirmDeleteText("");
      }}
      title={t("settings.deleteAccountTitle")}
      footer={
        <Button
          block
          variant="danger"
          disabled={confirmDeleteText.trim() !== "STERGE" || busyAccount}
          onClick={async () => {
            setBusyAccount(true);
            try {
              const uid = app.ctx?.userId;
              await app.deleteAccount();
              if (uid) {
                const cal = calorieDatabase();
                await Promise.all([
                  cal.entries.where("user_id").equals(uid).delete(),
                  cal.preferences.delete(uid),
                  cal.labels.where("user_id").equals(uid).delete(),
                  protocolZeroDatabase().delete(),
                ]).catch(() => undefined);
              }
              setDeletingAccount(false);
              toast(t("settings.accountDeleted"));
              router.push("/autentificare");
            } catch (e) {
              toast(e instanceof UserError ? e.message : t("settings.deleteAccountFailed"), { tone: "error" });
            } finally {
              setBusyAccount(false);
            }
          }}
        >
          {busyAccount ? t("settings.deleting") : t("settings.deleteAccount")}
        </Button>
      }
    >
      <div className="flex flex-col gap-3 text-[15px]">
        <p>{t("settings.accountIrreversible")}</p>
        <p className="text-ink-2">{t("settings.accountDeleteHouseholdWarning")}</p>
        <LabeledInput
          label={t("settings.confirmDelete")}
          value={confirmDeleteText}
          onChange={(e) => setConfirmDeleteText(e.target.value)}
          placeholder="STERGE"
          autoFocus
        />
      </div>
    </Sheet>
  );

  const legalFooter = (
    <footer className="mt-8 mb-4 flex justify-center items-center gap-4 text-xs text-ink-2">
      <Link href="/confidentialitate" className="inline-flex min-h-12 items-center px-2 hover:underline focus-visible:outline-2 focus-visible:outline-brand rounded">{t("auth.privacyPolicy")}</Link>
      <span aria-hidden>·</span>
      <Link href="/termeni" className="inline-flex min-h-12 items-center px-2 hover:underline focus-visible:outline-2 focus-visible:outline-brand rounded">{t("settings.terms")}</Link>
    </footer>
  );

  if (app.status === "no_household") {
    return (
      <>
        <PageHeader title={t("settings.welcome")} subtitle={t("settings.createHouseholdIntro")} />
        <Card className="p-4">
          <CreateHousehold first />
        </Card>
        <p className="mt-4 text-sm text-ink-2">{t("settings.invitationPrompt")}</p>
        <div className="mt-6 flex flex-col gap-2">
          <Button variant="ghost" icon={<LogOut size={18} />} onClick={() => void handleSignOut()}>{t("settings.signOut")}</Button>
          <Button variant="danger" icon={<Trash2 size={18} />} onClick={() => setDeletingAccount(true)}>{t("settings.deleteAccountShort")}</Button>
        </div>
        {legalFooter}
        {accountDeleteSheet}
        {unsyncedSheet}
      </>
    );
  }

  const household = app.household!;
  const cloud = app.mode === "cloud";

  async function download() {
    if (!app.ctx) return;
    const password = window.prompt(t("settings.backupPassword"));
    if (password === null) return;
    const confirmation = window.prompt(t("settings.confirmBackupPassword"));
    if (confirmation === null) return;
    if (password !== confirmation) {
      toast(t("settings.backupPasswordMismatch"), { tone: "error" });
      return;
    }
    try {
      const encrypted = await exportEncryptedHouseholdBackup(app.ctx, password);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([encrypted], { type: "application/json" }));
      a.download = `camara-${household.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.camara.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      toast(t("settings.backupCreated"));
    } catch (e) {
      toast(e instanceof UserError ? e.message : t("settings.backupCreateFailed"), { tone: "error" });
    }
  }

  async function restore(file: File | undefined) {
    if (!app.ctx || !file) return;
    const password = window.prompt(t("settings.restorePassword"));
    if (password === null) return;
    try {
      const json = await decryptHouseholdBackup(await file.text(), password);
      const r = await importHouseholdData(app.ctx, json);
      toast(r.added + r.updated === 0 ? t("settings.backupUpToDate") : `Gata. Am adăugat ${r.added} și am actualizat ${r.updated} înregistrări locale.`);
    } catch (e) {
      toast(e instanceof UserError ? e.message : t("settings.restoreFailed"), { tone: "error" });
    }
  }

  return (
    <>
      <PageHeader title={t("settings.householdAndSettings")} subtitle={app.email ?? undefined} />

      <SectionTitle className="mt-2">
        <span className="inline-flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand" aria-hidden>
            <HouseIcon size={16} />
          </span>
          <span>{t("settings.household")}</span>
        </span>
      </SectionTitle>
      <Card className="p-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-lg font-semibold">{household.name}</p>
            <p className="text-sm text-ink-2">{t("settings.yourRole")}: {t(ROLE_LABELS[household.role])}</p>
          </div>
          {cloud && household.role !== "member" && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setNewName(household.name);
                setRenaming(true);
              }}
            >{t("settings.rename")}</Button>
          )}
        </div>
        {app.households.length > 1 && (
          <div className="mt-4">
            <LabeledSelect label={t("settings.activeHousehold")} value={household.id} onChange={(e) => app.switchHousehold(e.target.value)}>
              {app.households.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </LabeledSelect>
          </div>
        )}
        {cloud && (
          <Button variant="ghost" size="sm" className="mt-3" icon={<AddMark size={16} />} onClick={() => setCreatingAnother(true)}>{t("settings.anotherHousehold")}</Button>
        )}
      </Card>

      <SectionTitle>
        <span className="inline-flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand" aria-hidden>
            <Users size={16} />
          </span>
          <span>{t("settings.members")}</span>
        </span>
      </SectionTitle>
      {cloud ? <Members /> : <Card className="p-4 text-sm text-ink-2">{t("settings.demoMembers")}</Card>}

      <FamilyProfilesSection />

      <SectionTitle>
        <span className="inline-flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand" aria-hidden>
            <MapPin size={16} />
          </span>
          <span>{t("settings.marketsAndProducers")}</span>
        </span>
      </SectionTitle>
      <Card className="flex flex-col gap-3 p-4">
        <p className="text-sm text-ink-2">{t("settings.placesDescription")}</p>
        <Places />
      </Card>

      <SectionTitle>
        <span className="inline-flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand" aria-hidden>
            <SettingsIcon size={16} />
          </span>
          <span>{t("navigation.settings")}</span>
        </span>
      </SectionTitle>
      <Settings />

      <SectionTitle>
        <span className="inline-flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand" aria-hidden>
            <FileText size={16} />
          </span>
          <span>{t("settings.guide")}</span>
        </span>
      </SectionTitle>
      <Card className="flex flex-col gap-3 p-4">
        <p className="text-sm text-ink-2">{t("settings.guideDescription")}</p>
        <Link
          href="/ghid"
          className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-secondary-container text-[15px] font-medium text-on-secondary-container transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          <FileText size={18} />{t("settings.usePantry")}</Link>
      </Card>

      <SectionTitle>
        <span className="inline-flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand" aria-hidden>
            <ShieldCheck size={16} />
          </span>
          <span>{t("settings.yourData")}</span>
        </span>
      </SectionTitle>
      <Card className="flex flex-col gap-3 p-4">
        <p className="text-sm text-ink-2">{t("settings.backupDescription")}</p>
        <Button variant="secondary" icon={<Download size={18} />} onClick={download}>{t("settings.downloadData")}</Button>
        <label className="inline-flex h-12 cursor-pointer items-center justify-center gap-2 rounded-full bg-secondary-container text-[15px] font-medium text-on-secondary-container transition hover:brightness-95 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand">
          <Upload size={18} />{t("settings.uploadBackup")}<input
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={(e) => {
              void restore(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
        <p className="text-xs text-ink-2">{t("settings.backupContents")}</p>
      </Card>
      {app.isAppAdmin && (
        <>
          <SectionTitle>
            <span className="inline-flex items-center gap-2.5">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand" aria-hidden>
                <Shield size={16} />
              </span>
              <span>{t("settings.adminSection")}</span>
            </span>
          </SectionTitle>
          <Card className="p-4">
            <Link href="/admin/" className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-secondary-container text-[15px] font-medium text-on-secondary-container transition hover:brightness-95">
              <Shield size={18} />{t("settings.adminCatalog")}
            </Link>
          </Card>
        </>
      )}

      {cloud && (
        <>
          <SectionTitle>
            <span className="inline-flex items-center gap-2.5">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand" aria-hidden>
                <Users size={16} />
              </span>
              <span>{t("settings.yourAccount")}</span>
            </span>
          </SectionTitle>
          <Card className="flex flex-col gap-3 p-4">
            <LabeledInput label={t("settings.displayName")} value={profileName} onChange={(e) => setProfileName(e.target.value)} maxLength={60} />
            <Button
              variant="secondary"
              icon={<Check size={18} />}
              onClick={async () => {
                try {
                  await hh.updateDisplayName(app.userId!, profileName);
                  await app.setLocalDisplayName(profileName);
                  toast(t("settings.savedName"));
                } catch (e) {
                  toast(e instanceof UserError ? e.message : t("settings.genericFailure"), { tone: "error" });
                }
              }}
            >{t("settings.saveName")}</Button>
            <Button variant="ghost" icon={<LogOut size={18} />} onClick={() => void handleSignOut()}>{t("settings.signOut")}</Button>
            <Button variant="danger" icon={<Trash2 size={18} />} onClick={() => setDeletingAccount(true)}>{t("settings.deleteAccountShort")}</Button>
            {household.role === "owner" && (
              <Button variant="danger" icon={<Trash2 size={18} />} onClick={() => setDeleting(true)}>{t("settings.deleteHousehold")}</Button>
            )}
          </Card>
        </>
      )}

      <Sheet open={renaming} onClose={() => setRenaming(false)} title={t("settings.renameHousehold")} footer={
        <Button
          block
          onClick={async () => {
            try {
              await hh.renameHousehold(household.id, newName);
              await app.refreshHouseholds();
              setRenaming(false);
            } catch (e) {
              toast(e instanceof UserError ? e.message : t("settings.genericFailure"), { tone: "error" });
            }
          }}
        >{t("householdProfiles.save")}</Button>
      }>
        <LabeledInput label={t("settings.name")} value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={80} autoFocus />
      </Sheet>

      <Sheet open={creatingAnother} onClose={() => setCreatingAnother(false)} title={t("settings.newHousehold")}>
        <CreateHousehold first={false} />
      </Sheet>

      <Sheet
        open={deleting}
        onClose={() => setDeleting(false)}
        title={t("settings.deleteHouseholdTitle")}
        footer={
          <Button
            block
            variant="danger"
            disabled={confirmName.trim() !== household.name}
            onClick={async () => {
              try {
                await hh.deleteHousehold(household.id);
                setDeleting(false);
                await app.refreshHouseholds();
                router.push("/");
              } catch (e) {
                toast(e instanceof UserError ? e.message : t("settings.genericFailure"), { tone: "error" });
              }
            }}
          >{t("settings.permanentlyDelete")}</Button>
        }
      >
        <div className="flex flex-col gap-3 text-[15px]">
          <p>{t("settings.householdDeleteWarning")}</p>
          <LabeledInput label={`Scrie „${household.name}” ca să confirmi`} value={confirmName} onChange={(e) => setConfirmName(e.target.value)} />
        </div>
      </Sheet>

      {legalFooter}
      {accountDeleteSheet}
      {unsyncedSheet}
    </>
  );
}

export default function Page() {
  return (
    <AppShell>
      <HouseholdScreen />
    </AppShell>
  );
}
