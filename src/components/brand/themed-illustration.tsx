import type { ReactNode } from "react";

export type CamaraIllustrationScene =
  | "welcome"
  | "onboarding-stock"
  | "onboarding-recipes"
  | "onboarding-budget"
  | "empty-pantry"
  | "empty-shopping";

export function ThemedIllustration({
  scene,
  alt,
  className = "",
  fallback,
}: {
  scene: CamaraIllustrationScene;
  alt: string;
  className?: string;
  fallback?: ReactNode;
}) {
  return (
    <div className={`camara-illustration ${className}`}>
      <img
        src={`/illustrations/${scene}-light.svg`}
        alt={alt}
        className="camara-illustration-light"
        loading="lazy"
        decoding="async"
        onError={(event) => { event.currentTarget.style.display = "none"; }}
      />
      <img
        src={`/illustrations/${scene}-dark.svg`}
        alt=""
        aria-hidden="true"
        className="camara-illustration-dark"
        loading="lazy"
        decoding="async"
        onError={(event) => { event.currentTarget.style.display = "none"; }}
      />
      {fallback && <span className="block" aria-hidden="true">{fallback}</span>}
    </div>
  );
}
