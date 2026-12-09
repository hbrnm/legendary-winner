"use client";

import type { ReactNode } from "react";
import Link from "next/link";

type BentoGridProps = {
  children: ReactNode;
  /** Pe mobil (360–430 px), folosește `2` doar pentru tile-uri scurte de metrici. */
  cols?: 1 | 2;
  /** Coloane pe ecrane >= 720px. */
  desktopCols?: 1 | 2 | 3;
  className?: string;
};

const DESKTOP_COLS: Record<1 | 2 | 3, string> = {
  1: "md:grid-cols-1",
  2: "md:grid-cols-2",
  3: "md:grid-cols-3",
};

/** Grilă Bento responsivă, sigură la 360 px fără overflow orizontal. */
export function BentoGrid({ children, cols = 1, desktopCols = 2, className = "" }: BentoGridProps) {
  const baseClass = cols === 2 ? "bento-grid-2" : "bento-grid";
  return <div className={`${baseClass} ${DESKTOP_COLS[desktopCols]} ${className}`}>{children}</div>;
}

type BentoCardVariant = "default" | "tint" | "hero" | "interactive";
type BentoPadding = "none" | "sm" | "md" | "lg";

const VARIANT_CLASSES: Record<BentoCardVariant, string> = {
  default: "bento-card",
  tint: "bento-card-tint",
  hero: "bento-card-hero",
  interactive: "bento-card cursor-pointer transition duration-150 ease-out hover:border-brand/40 active:scale-[0.99]",
};

const PADDING_CLASSES: Record<BentoPadding, string> = {
  none: "",
  sm: "p-3.5",
  md: "p-4 sm:p-5",
  lg: "p-5 sm:p-6",
};

type BentoCardProps = {
  children: ReactNode;
  variant?: BentoCardVariant;
  padding?: BentoPadding;
  href?: string;
  onClick?: () => void;
  className?: string;
  "aria-label"?: string;
};

/** Card modular Bento cu raze generoase și variante semantice. */
export function BentoCard({
  children,
  variant = "default",
  padding = "md",
  href,
  onClick,
  className = "",
  ...rest
}: BentoCardProps) {
  const classes = `${VARIANT_CLASSES[variant]} ${PADDING_CLASSES[padding]} ${className}`;
  if (href) {
    return (
      <Link href={href} className={`block focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${classes}`} {...rest}>
        {children}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={`w-full text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${classes}`} {...rest}>
        {children}
      </button>
    );
  }
  return (
    <div className={classes} {...rest}>
      {children}
    </div>
  );
}

type StatTone = "brand" | "info" | "warn" | "accent" | "neutral";

const CARD_TONES: Record<StatTone, string> = {
  brand: "bg-brand-soft! border-line/80!",
  info: "bg-info-soft! border-line/80!",
  warn: "bg-warn-soft! border-line/80!",
  accent: "bg-accent-soft! border-line/80!",
  neutral: "bg-surface-container! border-line/80!",
};

const ICON_TONES: Record<StatTone, string> = {
  brand: "bg-surface text-brand",
  info: "bg-surface text-info",
  warn: "bg-surface text-warn",
  accent: "bg-surface text-accent",
  neutral: "bg-surface text-ink-2",
};

const VALUE_TONES: Record<StatTone, string> = {
  brand: "text-ink",
  info: "text-ink",
  warn: "text-ink",
  accent: "text-accent",
  neutral: "text-ink",
};

type StatTileProps = {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  tone?: StatTone;
  href?: string;
  onClick?: () => void;
  className?: string;
};

/** Tile compact Bento pentru indicatori numerici cu aliniere tabulară. */
export function StatTile({
  label,
  value,
  hint,
  icon,
  tone = "neutral",
  href,
  onClick,
  className = "",
}: StatTileProps) {
  return (
    <BentoCard
      variant={href || onClick ? "interactive" : "default"}
      padding="sm"
      href={href}
      onClick={onClick}
      className={`flex min-h-[104px] flex-col justify-between gap-2 ${CARD_TONES[tone]} ${className}`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="min-w-0 text-xs font-semibold leading-snug text-ink-2">{label}</span>
        {icon && (
          <span className={`inline-flex size-8 shrink-0 items-center justify-center rounded-full shadow-card ${ICON_TONES[tone]}`} aria-hidden>
            {icon}
          </span>
        )}
      </div>
      <div className="min-w-0">
        <div className={`tabular text-xl font-bold leading-tight tracking-tight ${VALUE_TONES[tone]}`}>{value}</div>
        {hint && <div className="mt-0.5 truncate text-xs leading-snug text-ink-2">{hint}</div>}
      </div>
    </BentoCard>
  );
}

export function BentoTileHeader({
  title,
  icon,
  action,
  className = "",
}: {
  title: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex items-center justify-between gap-2 ${className}`}>
      <div className="flex min-w-0 items-center gap-2">
        {icon && <span className="shrink-0 text-brand" aria-hidden>{icon}</span>}
        <h3 className="min-w-0 truncate text-sm font-semibold text-ink">{title}</h3>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
