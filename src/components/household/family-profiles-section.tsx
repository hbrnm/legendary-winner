"use client";

import { useState } from "react";
import { useLanguage } from "@/components/app/language-provider";
import { Heart, Pencil, Trash2 } from "@/components/ui/icons";
import { useAction, useData } from "@/components/app/hooks";
import { AddMark, Button, IconButton } from "@/components/ui/button";
import { LabeledInput, Segmented } from "@/components/ui/fields";
import { Badge, Card, SectionTitle } from "@/components/ui/misc";
import { ConfirmSheet, Sheet } from "@/components/ui/sheet";
import { ALLERGEN_IDS, ALLERGEN_LABELS_RO } from "@/lib/domain/allergens";
import type { Allergen, FamilyProfile, FamilyProfileKind } from "@/lib/domain/types";
import { createFamilyProfile, deleteFamilyProfile, updateFamilyProfile } from "@/lib/services/family";
import { owned } from "@/lib/services/queries";

interface ProfileDraft {
  id: string | null;
  kind: FamilyProfileKind;
  name: string;
  ageYears: string;
  allergens: Allergen[];
  restrictions: string;
  preferences: string;
}

function parseTags(text: string): string[] {
  return text
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 10);
}

function toDraft(p?: FamilyProfile): ProfileDraft {
  if (!p) {
    return { id: null, kind: "copil", name: "", ageYears: "", allergens: [], restrictions: "", preferences: "" };
  }
  return {
    id: p.id,
    kind: p.kind,
    name: p.name,
    ageYears: p.age_years != null ? String(p.age_years) : "",
    allergens: [...p.allergens],
    restrictions: p.restrictions.join(", "),
    preferences: p.preferences.join(", "),
  };
}

export function FamilyProfilesSection() {
  const { run, busy } = useAction();
  const { t } = useLanguage();
  const profiles = useData(async (ctx) => {
    const rows = await owned(ctx.db, "family_profiles", ctx.householdId);
    return [...rows].sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name, "ro") : a.kind === "adult" ? -1 : 1));
  }, []);

  const [draft, setDraft] = useState<ProfileDraft | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<FamilyProfile | null>(null);

  function toggleAllergen(a: Allergen) {
    if (!draft) return;
    const has = draft.allergens.includes(a);
    setDraft({
      ...draft,
      allergens: has ? draft.allergens.filter((x) => x !== a) : [...draft.allergens, a],
    });
  }

  async function save() {
    if (!draft) return;
    const rawAge = draft.ageYears.trim();
    const age = rawAge === "" ? null : Number(rawAge);
    const payload = {
      kind: draft.kind,
      name: draft.name.trim(),
      age_years: age,
      allergens: draft.allergens,
      restrictions: parseTags(draft.restrictions),
      preferences: parseTags(draft.preferences),
    };
    const ok = await run(
      async (ctx) => {
        if (draft.id) await updateFamilyProfile(ctx, draft.id, payload);
        else await createFamilyProfile(ctx, payload);
      },
      draft.id ? t("householdProfiles.saved") : t("householdProfiles.created"),
    );
    if (ok) setDraft(null);
  }

  return (
    <>
      <SectionTitle>
        <span className="inline-flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand" aria-hidden>
            <Heart size={16} />
          </span>
          <span>{t("householdProfiles.title")}</span>
        </span>
      </SectionTitle>
      <Card className="flex flex-col gap-3 p-4">
        <p className="text-sm text-ink-2">
          {t("householdProfiles.description")}
        </p>

        {profiles && profiles.length > 0 ? (
          <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-surface-2/60">
            {profiles.map((p) => (
              <li key={p.id} className="flex items-start gap-3 px-4 py-3">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-ink">{p.name}</span>
                    <Badge tone="neutral">
                      {p.kind === "copil" ? (p.age_years != null ? t("householdProfiles.childAge").replace("{age}", String(p.age_years)) : t("householdProfiles.child")) : t("householdProfiles.adult")}
                    </Badge>
                  </div>
                  {p.allergens.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {p.allergens.map((a) => (
                        <Badge key={a} tone="accent">
                          {ALLERGEN_LABELS_RO[a]}
                        </Badge>
                      ))}
                    </div>
                  )}
                  {p.restrictions.length > 0 && (
                    <p className="text-xs text-ink-2">{t("householdProfiles.restrictions").replace("{items}", p.restrictions.join(", "))}</p>
                  )}
                  {p.preferences.length > 0 && (
                    <p className="text-xs text-ink-3">{t("householdProfiles.preferences").replace("{items}", p.preferences.join(", "))}</p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <IconButton label={t("householdProfiles.edit").replace("{name}", p.name)} onClick={() => setDraft(toDraft(p))}>
                    <Pencil size={17} />
                  </IconButton>
                  <IconButton label={t("householdProfiles.delete").replace("{name}", p.name)} onClick={() => setConfirmDelete(p)}>
                    <Trash2 size={17} />
                  </IconButton>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-2xl bg-surface-2/60 p-3.5 text-sm text-ink-2">
            {t("householdProfiles.empty")}
          </p>
        )}

        <Button variant="secondary" block icon={<AddMark size={18} />} onClick={() => setDraft(toDraft())}>
          {t("householdProfiles.add")}
        </Button>
      </Card>

      <Sheet
        open={draft !== null}
        onClose={() => setDraft(null)}
        title={draft?.id ? t("householdProfiles.editTitle").replace("{name}", draft.name) : t("householdProfiles.newTitle")}
        footer={
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={() => setDraft(null)}>
              {t("householdProfiles.cancel")}
            </Button>
            <Button className="flex-1" disabled={busy || !draft?.name.trim()} onClick={() => void save()}>
              {t("householdProfiles.save")}
            </Button>
          </div>
        }
      >
        {draft && (
          <div className="flex flex-col gap-4">
            <Segmented<FamilyProfileKind>
              label={t("householdProfiles.type")}
              value={draft.kind}
              onChange={(kind) => setDraft({ ...draft, kind })}
              options={[
                { value: "copil", label: t("householdProfiles.child") },
                { value: "adult", label: t("householdProfiles.adult") },
              ]}
            />
            <LabeledInput
              label={t("householdProfiles.name")}
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              maxLength={60}
              placeholder={t("householdProfiles.nameExample")}
              autoFocus
            />
            {draft.kind === "copil" && (
              <LabeledInput
                label={t("householdProfiles.age")}
                inputMode="numeric"
                value={draft.ageYears}
                onChange={(e) => setDraft({ ...draft, ageYears: e.target.value.replace(/[^\d]/g, "") })}
                maxLength={3}
                placeholder={t("householdProfiles.ageExample")}
              />
            )}
            <div>
              <p className="mb-2 text-sm font-medium text-ink">{t("householdProfiles.allergens")}</p>
              <div className="grid grid-cols-2 gap-2">
                {ALLERGEN_IDS.map((a) => {
                  const active = draft.allergens.includes(a);
                  return (
                    <button
                      key={a}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleAllergen(a)}
                      className={`min-h-11 rounded-xl border px-3 py-2 text-left text-sm transition focus-visible:outline-2 focus-visible:outline-brand ${
                        active ? "border-accent bg-accent-soft font-semibold text-accent" : "border-line bg-surface text-ink hover:bg-surface-2"
                      }`}
                    >
                      {ALLERGEN_LABELS_RO[a]}
                    </button>
                  );
                })}
              </div>
            </div>
            <LabeledInput
              label={t("householdProfiles.restrictionsInput")}
              value={draft.restrictions}
              onChange={(e) => setDraft({ ...draft, restrictions: e.target.value })}
              placeholder={t("householdProfiles.restrictionsExample")}
            />
            <LabeledInput
              label={t("householdProfiles.preferencesInput")}
              value={draft.preferences}
              onChange={(e) => setDraft({ ...draft, preferences: e.target.value })}
              placeholder={t("householdProfiles.preferencesExample")}
              hint={t("householdProfiles.preferencesHint")}
            />
          </div>
        )}
      </Sheet>

      <ConfirmSheet
        open={confirmDelete !== null}
        title={confirmDelete ? t("householdProfiles.deleteTitle").replace("{name}", confirmDelete.name) : t("householdProfiles.deleteTitleFallback")}
        message={t("householdProfiles.deleteMessage")}
        confirmLabel={t("householdProfiles.deleteConfirm")}
        onClose={() => setConfirmDelete(null)}
        onConfirm={async () => {
          if (!confirmDelete) return;
          const ok = await run((ctx) => deleteFamilyProfile(ctx, confirmDelete.id), t("householdProfiles.deleted"));
          if (ok) setConfirmDelete(null);
        }}
      />
    </>
  );
}
