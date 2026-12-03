"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

interface ToastItem {
  id: number;
  message: string;
  tone: "info" | "error";
  action?: { label: string; run: () => void };
}

const ToastContext = createContext<(message: string, opts?: { tone?: "info" | "error"; action?: ToastItem["action"] }) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);
  const show = useCallback((message: string, opts: { tone?: "info" | "error"; action?: ToastItem["action"] } = {}) => {
    const id = Date.now() + Math.random();
    setItems((xs) => [...xs.slice(-2), { id, message, tone: opts.tone ?? "info", action: opts.action }]);
    setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), opts.action ? 6000 : 3500);
  }, []);

  useEffect(() => {
    const el = containerRef.current as (HTMLDivElement & { showPopover?: () => void; hidePopover?: () => void }) | null;
    if (!el || typeof el.showPopover !== "function") return;
    try {
      if (items.length > 0) {
        if (!el.matches(":popover-open")) el.showPopover();
      } else if (el.matches(":popover-open")) {
        el.hidePopover();
      }
    } catch {
      // Ignore in environments without Top Layer popover support.
    }
  }, [items.length]);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div
        ref={containerRef}
        popover="manual"
        aria-live="polite"
        className="app-toast pointer-events-none bottom-nav-safe fixed inset-x-0 top-auto z-50 m-0 mb-3 flex flex-col items-center gap-2 border-0 bg-transparent p-0 px-4 min-[600px]:mb-0"
      >
        {items.map((t) => (
          <div
            key={t.id}
            role={t.tone === "error" ? "alert" : "status"}
            className={`pointer-events-auto flex max-w-md items-center gap-3 rounded-2xl px-4 py-3 text-sm shadow-card ${t.tone === "error" ? "bg-error text-on-error" : "bg-ink text-bg"}`}
          >
            <span>{t.message}</span>
            {t.action && (
              <button
                type="button"
                className="inline-flex min-h-12 items-center px-2 font-semibold underline underline-offset-2 rounded focus-visible:outline-2 focus-visible:outline-brand-ink"
                onClick={() => {
                  t.action!.run();
                  setItems((xs) => xs.filter((x) => x.id !== t.id));
                }}
              >
                {t.action.label}
              </button>
            )}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
