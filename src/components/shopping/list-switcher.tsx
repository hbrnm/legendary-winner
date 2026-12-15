"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown } from "@/components/ui/icons";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/components/app/language-provider";
import { useActiveShoppingList } from "./active-list-provider";

export interface ListSwitcherItem {
  id: string;
  name: string;
}

export interface ListSwitcherProps {
  currentListId: string;
  lists: ListSwitcherItem[];
  className?: string;
  compact?: boolean;
}

export function ListSwitcher({ currentListId, lists, className = "", compact = false }: ListSwitcherProps) {
  const { locale } = useLanguage();
  const tr = (ro: string, en: string) => (locale === "en" ? en : ro);
  const router = useRouter();
  const { selectList } = useActiveShoppingList();
  const [open, setOpen] = useState(false);

  function handleSelect(id: string) {
    setOpen(false);
    selectList(id);
    router.push(`/cumparaturi/lista/?id=${id}`);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={tr("Comută lista de cumpărături", "Switch shopping list")}
        className={
          compact
            ? `inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink-2 transition-colors hover:bg-surface-container-high hover:text-ink focus-visible:outline-2 focus-visible:outline-brand ${className}`
            : `inline-flex min-h-11 items-center gap-1.5 rounded-full bg-surface-2 px-3.5 text-xs font-semibold text-ink transition-colors hover:bg-surface-container-high focus-visible:outline-2 focus-visible:outline-brand ${className}`
        }
      >
        {!compact && <span>{tr("Comută lista", "Switch list")}</span>}
        <ChevronDown size={compact ? 17 : 14} className={compact ? "" : "text-ink-2"} />
      </button>

      <Sheet open={open} onClose={() => setOpen(false)} title={tr("Comută lista de cumpărături", "Switch shopping list")}>
        <div className="flex flex-col gap-2">
          {lists.map((l) => (
            <button
              key={l.id}
              type="button"
              onClick={() => handleSelect(l.id)}
              className={`flex min-h-12 items-center justify-between rounded-xl px-4 text-left text-sm font-medium transition-colors ${
                l.id === currentListId ? "bg-brand text-brand-ink" : "bg-surface-2 text-ink hover:bg-surface-container-high"
              }`}
            >
              <span>{l.name}</span>
              {l.id === currentListId && <span className="text-xs">{tr("activă", "active")}</span>}
            </button>
          ))}
          <div className="mt-2 flex flex-col gap-2 border-t border-line pt-3">
            <Button
              block
              variant="secondary"
              onClick={() => {
                setOpen(false);
                router.push("/cumparaturi/?nou=1");
              }}
            >
              {tr("+ Listă nouă", "+ New list")}
            </Button>
            <Button
              block
              variant="ghost"
              onClick={() => {
                setOpen(false);
                router.push("/cumparaturi/?toate=1");
              }}
            >
              {tr("Vezi toate listele", "View all lists")}
            </Button>
          </div>
        </div>
      </Sheet>
    </>
  );
}
