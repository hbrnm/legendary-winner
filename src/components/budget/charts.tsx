"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useLanguage } from "@/components/app/language-provider";
import { formatRon } from "@/lib/domain/money";
import { count } from "@/lib/domain/text";

// Grafice simple, o singură serie (o culoare: brand). Valorile sunt scrise
// și sub formă de listă, deci nimic nu depinde doar de culoare.

export interface Bar {
  key: string;
  label: string;
  value: number;
  /** Evidențiată (ex. luna curentă). */
  current?: boolean;
  noData?: boolean;
  detail?: string;
  /** Tranzacții distincte în această grupă (bonuri / plăți manuale). */
  count?: number;
  /** Avatar circular: pictogramă pentru categorii, inițială pentru comercianți. */
  avatar?: { initial: string; glyph?: ReactNode; tone?: number };
}

/** Culori din tokeni CSS, nicio valoare scrisă direct. Indexul e determinist pe nume. */
const AVATAR_TONES = [
  "bg-brand-soft text-brand",
  "bg-accent-soft text-accent",
  "bg-info-soft text-info",
  "bg-warn-soft text-warn",
  "bg-sprout text-sprout-ink",
  "bg-secondary-container text-on-secondary-container",
  "bg-tertiary-container text-on-tertiary-container",
  "bg-surface-2 text-ink-2",
] as const;

const BAR_TONES = [
  "bg-brand",
  "bg-accent",
  "bg-info",
  "bg-warn",
  "bg-sprout",
  "bg-secondary",
  "bg-tertiary",
] as const;

function toneOf(text: string): number {
  let hash = 0;
  for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  return hash;
}

/** Înălțimile (0–1) coloanelor-schiță din graficul gol: nu sunt date, doar forma graficului. */
const GHOST = [0.45, 0.7, 0.55, 0.85, 0.6, 0.75, 0.5, 0.65];

/** Coloane verticale (ex. ultimele 6 luni). Fără nicio cheltuială, arată o schiță estompată și explicația. */
export function ColumnChart({ bars, title, reference }: { bars: Bar[]; title: string; reference?: { value: number; label: string } }) {
  const { locale } = useLanguage();
  const tr = (ro: string, en: string) => (locale === "en" ? en : ro);
  const [hover, setHover] = useState<number | null>(null);
  if (bars.length > 0 && (bars.every((b) => b.noData) || bars.every((b) => b.noData == null && b.value <= 0))) return <EmptyColumnChart bars={bars} title={title} />;
  const current = bars.find((bar) => bar.current);
  const barText = (bar: Bar) => bar.noData ? tr("Fără date", "No data") : formatRon(bar.value);
  const max = Math.max(1, ...bars.map((b) => b.value), reference?.value ?? 0);
  const W = 320;
  const H = 150;
  const top = 18;
  const base = H - 22;
  const slot = W / bars.length;
  const bw = Math.min(36, slot - 10);
  const y = (v: number) => base - (v / max) * (base - top);

  return (
    <figure className="relative">
      <figcaption className="sr-only">{title}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-44 w-full overflow-visible" role="img" aria-label={`${title}: ${bars.map((b) => `${b.label} ${barText(b)}`).join(", ")}`}>
        <line x1={0} x2={W} y1={base} y2={base} stroke="var(--line)" strokeWidth={1} />
        {reference && reference.value > 0 && (
          <g>
            <line x1={0} x2={W} y1={y(reference.value)} y2={y(reference.value)} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="4 4" />
            <text x={W} y={y(reference.value) - 4} textAnchor="end" fontSize={10} fill="var(--ink-2)">
              {reference.label}
            </text>
          </g>
        )}
        {bars.map((b, i) => {
          const x = i * slot + (slot - bw) / 2;
          const h = Math.max(b.value > 0 ? 2 : 0, base - y(b.value));
          return (
            <g key={b.key} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} tabIndex={0} aria-label={`${b.label}: ${barText(b)}`}>
              <rect x={i * slot} y={top - 10} width={slot} height={base - top + 10} fill="transparent" />
              <path
                d={h > 0 ? roundedTop(x, base - h, bw, h, Math.min(4, h)) : ""}
                fill="var(--brand)"
                opacity={hover === null || hover === i ? (b.current ? 1 : 0.55) : 0.3}
              />
              {h === 0 && <text x={x + bw / 2} y={base - 5} textAnchor="middle" fontSize={10} fill="var(--ink-2)">{b.noData ? "—" : b.value === 0 ? "0" : ""}</text>}
              <text x={x + bw / 2} y={H - 6} textAnchor="middle" fontSize={11} fill={b.current ? "var(--ink)" : "var(--ink-2)"} fontWeight={b.current ? 600 : 400}>
                {b.label}
              </text>
            </g>
          );
        })}
      </svg>
      {current && <p className="text-sm font-medium text-ink">{current.label} · {barText(current)}</p>}
      {bars.some((bar) => bar.noData) && <p className="text-xs text-ink-2">{tr("— Fără date", "— No data")}</p>}
      {hover !== null && bars[hover] && (
        <div
          className="pointer-events-none absolute -top-2 rounded-md bg-ink px-2 py-1 text-xs text-bg shadow-card"
          style={{ left: `${((hover + 0.5) / bars.length) * 100}%`, transform: "translateX(-50%)" }}
        >
          {bars[hover].label}: {barText(bars[hover])}
        </div>
      )}
    </figure>
  );
}

function EmptyColumnChart({ bars, title }: { bars: Bar[]; title: string }) {
  const { locale } = useLanguage();
  const tr = (ro: string, en: string) => (locale === "en" ? en : ro);
  const W = 320;
  const H = 150;
  const top = 18;
  const base = H - 22;
  const slot = W / bars.length;
  const bw = Math.min(36, slot - 10);
  return (
    <figure className="relative">
      <figcaption className="sr-only">{title}: {tr("încă nicio cheltuială", "no expenses yet")}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-44 w-full" aria-hidden>
        <line x1={0} x2={W} y1={base} y2={base} stroke="var(--line)" strokeWidth={1} />
        {bars.map((b, i) => {
          const h = GHOST[i % GHOST.length] * (base - top);
          const x = i * slot + (slot - bw) / 2;
          return (
            <g key={b.key}>
              <path d={roundedTop(x, base - h, bw, h, 4)} fill="var(--line)" opacity={0.6} />
              <text x={x + bw / 2} y={H - 6} textAnchor="middle" fontSize={11} fill="var(--ink-3)">
                {b.label}
              </text>
            </g>
          );
        })}
      </svg>
      <p className="app-card absolute inset-x-0 top-1/3 mx-auto w-fit max-w-[85%] px-3 py-2 text-center text-sm text-ink-2">{tr("Graficul se umple după primele cumpărături.", "The chart fills in after your first purchases.")}</p>
      {bars.every((bar) => bar.noData) && <p className="text-xs text-ink-2">{tr("Fără date pentru perioada afișată.", "No data for the displayed period.")}</p>}
    </figure>
  );
}

function roundedTop(x: number, y: number, w: number, h: number, r: number): string {
  return `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`;
}

/** Bare orizontale cu avatar, etichetă, tranzacții, sumă și procent. Culorile vin din tokeni. */
export function BarList({ bars, total, onSelect, hrefFor }: { bars: Bar[]; total: number; onSelect?: (key: string) => void; hrefFor?: (key: string) => string }) {
  const { locale } = useLanguage();
  const tr = (ro: string, en: string) => (locale === "en" ? en : ro);
  const rowClass = "block min-h-11 w-full min-w-0 rounded-xl px-2 py-1 text-left hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-brand";
  return (
    <ul className="flex flex-col gap-2.5">
      {bars.map((b) => {
        const share = total > 0 ? (b.value / total) * 100 : null;
        const shareLabel = share == null ? "—" : share > 0 && share < 1 ? "<1%" : `${Math.round(share)}%`;
        const tone = toneOf(b.key);
        const avatar = b.avatar ?? { initial: b.label.trim().charAt(0).toUpperCase() || "?", tone };
        const avatarTone = avatar.tone ?? tone;
        const content = (
          <div className="flex items-start gap-3">
            <span
              data-part="avatar"
              aria-hidden
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${AVATAR_TONES[avatarTone % AVATAR_TONES.length]}`}
            >
              {avatar.glyph ?? avatar.initial}
            </span>
            <div className="min-w-0 flex-1">
              <div className="mb-1 flex flex-wrap items-start justify-between gap-x-2 gap-y-0.5 text-sm">
                <span className="min-w-0 break-words text-ink">
                  <span className="block">{b.label}</span>
                  {b.count != null && <span data-part="count" className="mt-0.5 block text-xs font-normal text-ink-2">{locale === "en" ? `${b.count} ${b.count === 1 ? "transaction" : "transactions"}` : count(b.count, "tranzacție", "tranzacții")}</span>}
                </span>
                <span className="shrink-0 text-xs text-ink-2">
                  {formatRon(b.value)} <span>· {shareLabel}</span>
                </span>
              </div>
              {b.detail && <p className="mb-1 text-xs tabular text-ink-2">{b.detail}</p>}
              <div className="h-2 rounded-full bg-surface-2" aria-hidden>
                <div data-part="bar-fill" className={`h-full rounded-r rounded-l-sm ${BAR_TONES[tone % BAR_TONES.length]}`} style={{ width: `${Math.max(0, Math.min(100, share ?? 0))}%` }} />
              </div>
            </div>
          </div>
        );
        return (
          <li key={b.key} title={`${b.label}: ${formatRon(b.value)}`}>
            {hrefFor ? (
              <div className="flex items-center gap-1">
                <Link href={hrefFor(b.key)} aria-label={tr(`Vezi cheltuielile din ${b.label}`, `View expenses in ${b.label}`)}
                  aria-description={`${formatRon(b.value)} · ${shareLabel}${b.detail ? ` · ${b.detail}` : ""}`}
                  className={rowClass}>{content}</Link>
                {onSelect && <button type="button" onClick={() => onSelect(b.key)} aria-label={tr(`Evoluția cheltuielilor din ${b.label}`, `Expense trend for ${b.label}`)}
                  className="min-h-11 shrink-0 rounded-xl px-2 text-xs font-medium text-brand hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-brand">{tr("Evoluție", "Trend")}</button>}
              </div>
            ) : onSelect ? (
              <button
                type="button"
                onClick={() => onSelect(b.key)}
                aria-label={tr(`Vezi cheltuielile din ${b.label}`, `View expenses in ${b.label}`)}
                className="-mx-2 block min-h-11 w-[calc(100%+16px)] rounded-xl px-2 py-1 text-left transition-colors duration-150 ease-out hover:bg-surface-2 active:bg-surface-2 focus-visible:outline-2 focus-visible:outline-brand"
              >
                {content}
              </button>
            ) : (
              content
            )}
          </li>
        );
      })}
    </ul>
  );
}
