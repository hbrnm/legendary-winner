"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

function resolveMonogramSrc(): string {
  const theme = document.documentElement.dataset.theme;
  const isDark =
    theme === "intunecat" ||
    (theme !== "luminos" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  return isDark ? "/brand/camara-monogram-dark.svg" : "/brand/camara-monogram-light.svg";
}

export function CamaraMonogram({ size = 48, className = "" }: { size?: number; className?: string }) {
  const [src, setSrc] = useState("/brand/camara-monogram.svg");

  useEffect(() => {
    const update = () => setSrc(resolveMonogramSrc());
    update();

    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    media.addEventListener("change", update);

    return () => {
      observer.disconnect();
      media.removeEventListener("change", update);
    };
  }, []);

  return (
    <Image
      src={src}
      width={size}
      height={size}
      alt=""
      className={`shrink-0 ${className}`}
    />
  );
}
