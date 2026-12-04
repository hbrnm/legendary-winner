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
    <picture className={className}>
      <source media="(prefers-color-scheme: dark)" srcSet={`/illustrations/${scene}-dark.svg`} />
      <img
        src={`/illustrations/${scene}-light.svg`}
        alt={alt}
        className="h-auto w-full"
        loading="lazy"
        onError={(event) => {
          event.currentTarget.style.display = "none";
        }}
      />
      {fallback && <span className="block" aria-hidden="true">{fallback}</span>}
    </picture>
  );
}
