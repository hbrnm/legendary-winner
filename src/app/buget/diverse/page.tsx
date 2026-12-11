"use client";

import { useState } from "react";
import { AppShell } from "@/components/app/shell";
import { useApp } from "@/components/app/app-provider";
import { useAction, useData } from "@/components/app/hooks";
import { AIProposalCard } from "@/components/ui/ai-proposal-card";
import { Button } from "@/components/ui/button";
import { EmptyState, Spinner, PageHeader } from "@/components/ui/misc";
import { LabeledSelect } from "@/components/ui/fields";
import { useToast } from "@/components/ui/toast";
import { createAiProposal, type AiProposal } from "@/lib/domain/ai-governance";
import { callAiAssistant, isCloudConfigured } from "@/lib/supabase/client";
import { visible } from "@/lib/services/queries";
import { diverseToSort, moveOutOfDiverse } from "@/lib/services/receipts";
import { formatRon } from "@/lib/domain/money";
import { formatShortDate } from "@/lib/domain/dates";

// Produsele ajunse în „Diverse” (de pe bonuri, înainte de categoriile propuse),
// mutate în categoria potrivită, cu tot cu cumpărăturile de până acum (.tasks/016).

function DiverseScreen() {
  const toast = useToast();
  const { mode } = useApp();
  const { run, busy } = useAction();
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiProposal, setAiProposal] = useState<AiProposal<Array<{ key: string; label: string; category_id: string; category_name: string; reason: string }>> | null>(null);
  const data = useData(async (ctx) => {
    const [groups, categories] = await Promise.all([diverseToSort(ctx), visible(ctx.db, "product_categories", ctx.householdId)]);
    return {
      groups,
      categories: categories.sort((a, b) => a.sort_order - b.sort_order),
    };
  });

  if (!data) return <Spinner />;
  const catName = new Map(data.categories.map((c) => [c.id, c.name]));

  return (
    <>
      <PageHeader variant="compact" back={{ href: "/buget/", label: "Înapoi la buget" }} title="Produse din Diverse" />
      {data.groups.length === 0 ? (
        <EmptyState title="Nu mai ai nimic în Diverse." />
      ) : (
        <>
          <p className="mb-3 text-sm text-ink-2">Alege categoria potrivită. Se mută și cumpărăturile de până acum, ca bugetul să arate unde s-au dus banii.</p>
          {mode === "cloud" && isCloudConfigured && !aiProposal && (
            <div className="mb-3 flex flex-col gap-2">
              <Button
                variant="secondary"
                disabled={aiBusy || busy}
                onClick={async () => {
                  if (mode !== "cloud" || !isCloudConfigured) return;
                  setAiBusy(true);
                  setAiError(null);
                  try {
                    const res = await callAiAssistant({
                      kind: "categorize_diverse",
                      items: data.groups.map((g) => ({ key: g.key, label: g.label })),
                      categories: data.categories.map((c) => ({ id: c.id, name: c.name })),
                    });
                    if (!res.ok) throw new Error("Nu am putut obține sugestii AI acum.");
                    const raw = (await res.json()) as {
                      summary: string;
                      confidence: "ridicata" | "medie" | "scazuta";
                      suggestions: Array<{ key: string; category_id: string; reason: string }>;
                    };
                    const groupMap = new Map(data.groups.map((g) => [g.key, g.label]));
                    const items = (raw.suggestions ?? []).map((s) => ({
                      ...s,
                      label: groupMap.get(s.key) ?? s.key,
                      category_name: catName.get(s.category_id) ?? s.category_id,
                    }));
                    if (items.length === 0) throw new Error("Nu am găsit sugestii potrivite.");
                    setAiProposal(
                      createAiProposal({
                        title: "Sugestii categorii (AI)",
                        summary: raw.summary || `Am propus categorii pentru ${items.length} produse.`,
                        sources: [`${data.groups.length} produse din Diverse`, `${data.categories.length} categorii`],
                        confidence: raw.confidence,
                        uncertainty_note: "Verifică încadrările înainte de mutare; poți modifica oricând ulterior.",
                        possible_errors: ["Unele denumiri prescurtate de pe bonuri pot fi ambigue."],
                        data: items,
                      }),
                    );
                  } catch (e) {
                    setAiError(e instanceof Error ? e.message : "Nu am putut obține sugestii AI.");
                  } finally {
                    setAiBusy(false);
                  }
                }}
              >
                {aiBusy ? "Analizez produsele…" : "Sugerează categorii (AI)"}
              </Button>
              {aiError && <p role="alert" className="text-xs text-accent">{aiError}</p>}
            </div>
          )}
          {aiProposal && (
            <div className="mb-4">
              <AIProposalCard
                proposal={aiProposal}
                confirmLabel={`Mută ${aiProposal.data.length} produse`}
                busy={busy}
                onCancel={() => setAiProposal(null)}
                onConfirm={async () => {
                  const items = aiProposal.data;
                  const ok = await run(async (ctx) => {
                    for (const s of items) await moveOutOfDiverse(ctx, s.key, s.category_id);
                    return true;
                  });
                  if (ok) {
                    setAiProposal(null);
                    toast(`Am mutat ${items.length} produse în categoriile sugerate.`);
                  }
                }}
              >
                <ul className="max-h-48 divide-y divide-line overflow-y-auto rounded-xl bg-surface-2 px-3 text-xs">
                  {aiProposal.data.map((s) => (
                    <li key={s.key} className="py-1.5">
                      <span className="font-semibold text-ink">{s.label}</span> →{" "}
                      <span className="font-medium text-brand">{s.category_name}</span>
                      {s.reason && <p className="text-ink-2">{s.reason}</p>}
                    </li>
                  ))}
                </ul>
              </AIProposalCard>
            </div>
          )}
          <ul className="app-card divide-y divide-line overflow-hidden">
            {data.groups.map((g) => (
              <li key={g.key} className="flex flex-col gap-2 px-4 py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[15px] font-medium">{g.label}</p>
                    <p className="text-xs text-ink-2">{formatShortDate(g.last_bought)}</p>
                  </div>
                  <span className="shrink-0 font-medium">{formatRon(g.total)}</span>
                </div>
                <LabeledSelect
                  label="Categoria"
                  value="diverse"
                  disabled={busy}
                  onChange={(e) => {
                    const to = e.target.value;
                    void run((ctx) => moveOutOfDiverse(ctx, g.key, to), `Am mutat „${g.label}” la ${catName.get(to) ?? to}.`);
                  }}
                >
                  {data.categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </LabeledSelect>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

export default function Page() {
  return (
    <AppShell>
      <DiverseScreen />
    </AppShell>
  );
}
