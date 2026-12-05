type BrandMarkProps = {
  size?: number;
  className?: string;
};

/** Cămara monogram, drawn inline so its colors follow the app's selected theme. */
export function BrandMark({ size = 48, className = "" }: BrandMarkProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 128 128"
      width={size}
      height={size}
      role="img"
      aria-label="Monograma Cămara"
      className={`camara-brand-mark shrink-0 ${className}`}
    >
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d="M88 34A38 38 0 1 0 88 94" stroke="var(--camara-mark-stroke)" strokeWidth="8" />
        <rect x="50" y="44" width="32" height="40" rx="8" fill="var(--camara-mark-fill)" fillOpacity="0.22" stroke="var(--camara-mark-stroke)" strokeWidth="6.5" />
        <path d="M55 44V39H77V44" stroke="var(--camara-mark-stroke)" strokeWidth="6.5" />
        <rect x="51" y="30" width="30" height="8" rx="3.5" fill="var(--camara-mark-accent)" stroke="var(--camara-mark-stroke)" strokeWidth="5.5" />
      </g>
    </svg>
  );
}
