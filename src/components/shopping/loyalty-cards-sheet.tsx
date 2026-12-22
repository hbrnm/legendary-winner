"use client";

import { useState } from "react";
import { Trash2 } from "@/components/ui/icons";
import { useAction } from "@/components/app/hooks";
import { useLanguage } from "@/components/app/language-provider";
import { AddMark, Button, IconButton } from "@/components/ui/button";
import { LabeledInput, LabeledSelect } from "@/components/ui/fields";
import { Card } from "@/components/ui/misc";
import { Sheet } from "@/components/ui/sheet";
import type { LoyaltyCard, Retailer } from "@/lib/domain/types";
import { createLoyaltyCard, deleteLoyaltyCard } from "@/lib/services/loyalty";

interface LoyaltyCardsSheetProps {
  open: boolean;
  onClose: () => void;
  cards: LoyaltyCard[];
  retailers: Retailer[];
  activeRetailerId?: string | null;
}

export function LoyaltyCardsSheet({
  open,
  onClose,
  cards,
  retailers,
  activeRetailerId,
}: LoyaltyCardsSheetProps) {
  const { locale } = useLanguage();
  const tr = (ro: string, en: string) => (locale === "en" ? en : ro);
  const { run, busy } = useAction();
  const [adding, setAdding] = useState(false);
  const [retailerId, setRetailerId] = useState<string>(activeRetailerId ?? "");
  const [storeName, setStoreName] = useState("");
  const [cardName, setCardName] = useState("");
  const [cardCode, setCardCode] = useState("");
  const [note, setNote] = useState("");

  const sorted = [...cards].sort((a, b) => {
    const aMatch = activeRetailerId && a.retailer_id === activeRetailerId ? 0 : 1;
    const bMatch = activeRetailerId && b.retailer_id === activeRetailerId ? 0 : 1;
    return aMatch - bMatch || a.store_name.localeCompare(b.store_name, "ro");
  });

  function startAdd() {
    const matched = activeRetailerId ? retailers.find((r) => r.id === activeRetailerId) : undefined;
    setRetailerId(matched?.id ?? "");
    setStoreName(matched?.name ?? "");
    setCardName(matched ? `Card ${matched.name}` : "");
    setCardCode("");
    setNote("");
    setAdding(true);
  }

  function handleRetailerChange(id: string) {
    setRetailerId(id);
    const r = retailers.find((x) => x.id === id);
    if (r) {
      setStoreName(r.name);
      if (!cardName.trim()) setCardName(`Card ${r.name}`);
    }
  }

  const valid = storeName.trim().length > 0 && cardName.trim().length > 0;

  async function saveCard() {
    if (!valid) return;
    const ok = await run(
      (ctx) =>
        createLoyaltyCard(ctx, {
          retailer_id: retailerId || null,
          store_name: storeName.trim(),
          card_name: cardName.trim(),
          card_code: cardCode.trim() || null,
          note: note.trim() || null,
        }),
      tr("Card de fidelitate salvat.", "Loyalty card saved."),
    );
    if (ok) setAdding(false);
  }

  return (
    <Sheet open={open} onClose={onClose} title={tr("Carduri de fidelitate", "Loyalty cards")}>
      <div className="space-y-3">
        <p className="text-xs text-ink-2">
          {tr("Stochează doar numele și codul cardului pentru casă. Nu salva parole sau date de autentificare.", "Store only the card name and code for checkout. Never save passwords or login credentials.")}
        </p>

        {!adding && (
          <Button variant="secondary" icon={<AddMark size={16} />} onClick={startAdd}>
            {tr("Adaugă card", "Add card")}
          </Button>
        )}

        {adding && (
          <Card className="space-y-3 p-3.5">
            <LabeledSelect label={tr("Magazin din listă (opțional)", "Store from list (optional)")} value={retailerId} onChange={(e) => handleRetailerChange(e.target.value)}>
              <option value="">{tr("Alt magazin", "Other store")}</option>
              {retailers.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </LabeledSelect>
            <LabeledInput
              label={tr("Magazin", "Store")}
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              placeholder={tr("ex. Kaufland, Lidl, Mega Image", "e.g. Kaufland, Lidl, Mega Image")}
              maxLength={80}
            />
            <LabeledInput
              label={tr("Nume card", "Card name")}
              value={cardName}
              onChange={(e) => setCardName(e.target.value)}
              placeholder={tr("ex. Kaufland Card", "e.g. Kaufland Card")}
              maxLength={80}
            />
            <LabeledInput
              label={tr("Cod / număr card (opțional)", "Card code / number (optional)")}
              value={cardCode}
              onChange={(e) => setCardCode(e.target.value)}
              placeholder={tr("ex. 294000123456", "e.g. 294000123456")}
              maxLength={80}
            />
            <LabeledInput
              label={tr("Notă (opțional)", "Note (optional)")}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={tr("ex. Reducere 10% joi", "e.g. 10% off Thursdays")}
              maxLength={200}
            />
            <div className="flex gap-2">
              <Button className="min-w-0 flex-1" disabled={!valid || busy} onClick={saveCard}>
                {tr("Salvează", "Save")}
              </Button>
              <Button variant="ghost" className="shrink-0" onClick={() => setAdding(false)}>
                {tr("Anulează", "Cancel")}
              </Button>
            </div>
          </Card>
        )}

        {sorted.length === 0 && !adding ? (
          <p className="text-sm text-ink-2">{tr("Niciun card de fidelitate adăugat încă.", "No loyalty cards added yet.")}</p>
        ) : (
          <div className="space-y-2">
            {sorted.map((card) => (
              <Card key={card.id} className="flex items-start justify-between gap-2 p-3.5">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-ink-2">{card.store_name}</p>
                  <p className="text-[15px] font-semibold text-ink">{card.card_name}</p>
                  {card.card_code && (
                    <p className="mt-1 select-all rounded-lg bg-surface-2 px-2.5 py-1 text-sm font-medium tracking-wider text-ink tabular">
                      {card.card_code}
                    </p>
                  )}
                  {card.note && <p className="mt-1 text-xs text-ink-2">{card.note}</p>}
                </div>
                <IconButton
                  label={tr(`Șterge ${card.card_name}`, `Delete ${card.card_name}`)}
                  onClick={() => void run((ctx) => deleteLoyaltyCard(ctx, card.id), tr("Card șters.", "Card deleted."))}
                >
                  <Trash2 size={16} />
                </IconButton>
              </Card>
            ))}
          </div>
        )}
      </div>
    </Sheet>
  );
}
