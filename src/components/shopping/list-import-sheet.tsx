"use client";

import { useId, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Field, LabeledInput, LabeledSelect, TextArea } from "@/components/ui/fields";
import { useAction, useData } from "@/components/app/hooks";
import { useLanguage } from "@/components/app/language-provider";
import { useActiveShoppingList } from "./active-list-provider";
import { productSearchIndex } from "@/lib/services/catalog";
import { owned } from "@/lib/services/queries";
import { addItem, createList } from "@/lib/services/shopping";
import { parseQuickAdd, type QuickAdd } from "@/lib/domain/quick-add";
import { search } from "@/lib/domain/search";
import { formatShortDate, toISODate } from "@/lib/domain/dates";
import { count } from "@/lib/domain/text";
import { now } from "@/lib/clock";

/**
 * Sparge un text lipit din mesaje sau notițe în linii de produse cu cantitate și unitate opționale.
 * Păstrează virgulele zecimale („1,5 kg cartofi”), dar desparte elementele separate prin virgulă („lapte, pâine”).
 */
export function parseImportedListLines(raw: string): QuickAdd[] {
  return raw
    .split(/\r?\n|;|,(?=\s*[^\d\s])/)
    .map((segment) =>
      segment
        .trim()
        .replace(/^(?:[-*•·✓✔☐☑]+\s*|\[\s*[xX✓✔]?\s*\]\s*|\d+[.)]\s+)/, "")
        .trim(),
    )
    .filter(Boolean)
    .map(parseQuickAdd)
    .filter((item) => item.text.length > 0);
}

export function ListImportSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { locale } = useLanguage();
  const tr = (ro: string, en: string) => (locale === "en" ? en : ro);
  const router = useRouter();
  const pathname = usePathname();
  const { run, busy } = useAction();
  const { activeListId, selectList } = useActiveShoppingList();
  const textId = useId();
  const submitting = useRef(false);

  const [selectedListId, setSelectedListId] = useState<string>("");
  const [newListName, setNewListName] = useState(() => `${tr("Cumpărături", "Shopping")} ${formatShortDate(toISODate(now()))}`);
  const [rawText, setRawText] = useState("");
  const [error, setError] = useState<string | null>(null);

  const data = useData(
    async (ctx) => {
      const [lists, index] = await Promise.all([
        owned(ctx.db, "shopping_lists", ctx.householdId),
        productSearchIndex(ctx),
      ]);
      return {
        lists: lists.filter((l) => !l.archived_at).sort((a, b) => b.updated_at.localeCompare(a.updated_at)),
        index,
      };
    },
    [open],
  );

  const parsedItems = useMemo(() => parseImportedListLines(rawText), [rawText]);

  const routeListId =
    typeof window !== "undefined" && pathname.startsWith("/cumparaturi/lista")
      ? new URLSearchParams(window.location.search).get("id")
      : null;
  const activeLists = data?.lists ?? [];
  const defaultTarget =
    (routeListId && activeLists.some((l) => l.id === routeListId) ? routeListId : null) ??
    (activeListId && activeLists.some((l) => l.id === activeListId) ? activeListId : null) ??
    "nou";
  const effectiveTarget = selectedListId || defaultTarget;

  function handleClose() {
    if (busy || submitting.current) return;
    setError(null);
    onClose();
  }

  async function handleSubmit() {
    if (submitting.current) return;
    if (parsedItems.length === 0) {
      setError(tr("Scrie sau lipește cel puțin un produs.", "Type or paste at least one item."));
      return;
    }
    const creatingNew = effectiveTarget === "nou";
    const trimmedName = newListName.trim();
    if (creatingNew && !trimmedName) {
      setError(tr("Scrie numele listei noi.", "Enter the new list name."));
      return;
    }

    submitting.current = true;
    setError(null);
    try {
      const targetId = await run(async (ctx) => {
        const listId = creatingNew ? await createList(ctx, { name: trimmedName }) : effectiveTarget;
        const index = data?.index ?? (await productSearchIndex(ctx));
        for (const item of parsedItems) {
          const [topHit] = search(index, item.text, 1);
          const matchedId = topHit && topHit.score >= 70 ? topHit.doc.id : null;
          await addItem(ctx, listId, {
            product_id: matchedId,
            name: matchedId ? undefined : item.text,
            quantity: item.quantity,
            unit: item.unit,
          });
        }
        return listId;
      }, locale === "en" ? `Added ${parsedItems.length} ${parsedItems.length === 1 ? "item" : "items"} to list.` : `Am adăugat ${count(parsedItems.length, "produs", "produse")} pe listă.`);

      if (targetId) {
        selectList(targetId);
        setRawText("");
        setSelectedListId("");
        setNewListName(`${tr("Cumpărături", "Shopping")} ${formatShortDate(toISODate(now()))}`);
        onClose();
        router.push(`/cumparaturi/lista/?id=${targetId}`);
      }
    } finally {
      submitting.current = false;
    }
  }

  return (
    <Sheet
      open={open}
      onClose={handleClose}
      title={tr("Importă listă", "Import list")}
      footer={
        <Button block disabled={busy || parsedItems.length === 0} onClick={() => void handleSubmit()}>
          {busy ? tr("Se adaugă…", "Adding…") : parsedItems.length > 0 ? (locale === "en" ? `Add ${parsedItems.length} ${parsedItems.length === 1 ? "item" : "items"}` : `Adaugă ${count(parsedItems.length, "produs", "produse")}`) : tr("Adaugă pe listă", "Add to list")}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm text-ink-2">
          {tr("Lipește o listă din mesaje sau notițe (câte un produs pe rând ori despărțite prin virgulă). Poți include și cantități, de exemplu „2 kg cartofi”.", "Paste a list from messages or notes (one item per line or comma-separated). You can include quantities, e.g. “2 kg potatoes”.")}
        </p>
        <LabeledSelect
          label={tr("Unde adaug produsele", "Where to add items")}
          value={effectiveTarget}
          onChange={(e) => {
            setSelectedListId(e.target.value);
            setError(null);
          }}
        >
          {activeLists.map((l) => (
            <option key={l.id} value={l.id}>
              {tr(`Pe lista „${l.name}”`, `On list “${l.name}”`)}
            </option>
          ))}
          <option value="nou">{tr("+ Listă nouă", "+ New list")}</option>
        </LabeledSelect>

        {effectiveTarget === "nou" && (
          <LabeledInput
            label={tr("Numele noii liste", "New list name")}
            value={newListName}
            onChange={(e) => {
              setNewListName(e.target.value);
              setError(null);
            }}
            maxLength={80}
          />
        )}

        <Field
          label={tr("Produse de importat", "Items to import")}
          htmlFor={textId}
          hint={parsedItems.length > 0 ? (locale === "en" ? `Recognized ${parsedItems.length} ${parsedItems.length === 1 ? "item" : "items"}.` : `Am recunoscut ${count(parsedItems.length, "produs", "produse")}.`) : undefined}
          error={error}
        >
          <TextArea
            id={textId}
            autoFocus
            rows={7}
            placeholder={tr("2 kg cartofi\nlapte 2 l\n10 ouă\npâine", "2 kg potatoes\nmilk 2 l\n10 eggs\nbread")}
            value={rawText}
            onChange={(e) => {
              setRawText(e.target.value);
              setError(null);
            }}
          />
        </Field>
      </div>
    </Sheet>
  );
}
