"use client";

import { useState } from "react";
import { Trash2 } from "@/components/ui/icons";
import { useAction } from "@/components/app/hooks";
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
      "Card de fidelitate salvat.",
    );
    if (ok) setAdding(false);
  }

  return (
    <Sheet open={open} onClose={onClose} title="Carduri de fidelitate">
      <div className="space-y-3">
        <p className="text-xs text-ink-2">
          Stochează doar numele și codul cardului pentru casă. Nu salva parole sau date de autentificare.
        </p>

        {!adding && (
          <Button variant="secondary" icon={<AddMark size={16} />} onClick={startAdd}>
            Adaugă card
          </Button>
        )}

        {adding && (
          <Card className="space-y-3 p-3.5">
            <LabeledSelect label="Magazin din listă (opțional)" value={retailerId} onChange={(e) => handleRetailerChange(e.target.value)}>
              <option value="">Alt magazin</option>
              {retailers.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </LabeledSelect>
            <LabeledInput
              label="Magazin"
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              placeholder="ex. Kaufland, Lidl, Mega Image"
              maxLength={80}
            />
            <LabeledInput
              label="Nume card"
              value={cardName}
              onChange={(e) => setCardName(e.target.value)}
              placeholder="ex. Kaufland Card"
              maxLength={80}
            />
            <LabeledInput
              label="Cod / număr card (opțional)"
              value={cardCode}
              onChange={(e) => setCardCode(e.target.value)}
              placeholder="ex. 294000123456"
              maxLength={80}
            />
            <LabeledInput
              label="Notă (opțional)"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="ex. Reducere 10% joi"
              maxLength={200}
            />
            <div className="flex gap-2">
              <Button block disabled={!valid || busy} onClick={saveCard}>
                Salvează
              </Button>
              <Button variant="ghost" onClick={() => setAdding(false)}>
                Anulează
              </Button>
            </div>
          </Card>
        )}

        {sorted.length === 0 && !adding ? (
          <p className="text-sm text-ink-2">Niciun card de fidelitate adăugat încă.</p>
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
                  label={`Șterge ${card.card_name}`}
                  onClick={() => void run((ctx) => deleteLoyaltyCard(ctx, card.id), "Card șters.")}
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
