// Pregătirea fotografiilor de rețetă pe telefon, înainte de trimiterea la
// funcția Edge `read-recipe`: redimensionare (latura mare max. 1600 px, fără
// mărire), recodare JPEG (elimină metadatele EXIF / locația GPS) și comprimare
// sub țintă ca și 4 pagini să încapă confortabil în limita cererii.

import { UserError } from "@/lib/services/context";
import type { RecipePhotoInput } from "@/lib/server/read-recipe";

export const RECIPE_PHOTO_MAX_SIDE = 1600;
export const RECIPE_PHOTO_TARGET_BYTES = 800_000;
export const RECIPE_PHOTO_MAX_BYTES = 1_100_000;
export const RECIPE_PHOTO_QUALITIES = [0.82, 0.72, 0.62, 0.52] as const;

/** Dimensiunile scalate ca latura mare să nu depășească `maxSide`, fără mărire. */
export function fitRecipePhoto(width: number, height: number, maxSide = RECIPE_PHOTO_MAX_SIDE): { width: number; height: number } {
  if (width <= 0 || height <= 0) return { width: 1, height: 1 };
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** Octeții în base64, pe bucăți (un singur apel cu toți octeții poate depăși stiva). */
export function bytesToBase64(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(out);
}

/** Prima variantă JPEG sub țintă; altfel cea mai mică dacă încape în limita pe poză. */
export function pickRecipeEncoding<T extends { size: number }>(attempts: readonly T[]): T | null {
  const ok = attempts.find((a) => a.size > 0 && a.size <= RECIPE_PHOTO_TARGET_BYTES);
  if (ok) return ok;
  const smallest = [...attempts].filter((a) => a.size > 0).sort((a, b) => a.size - b.size)[0];
  return smallest && smallest.size <= RECIPE_PHOTO_MAX_BYTES ? smallest : null;
}

function canvasToJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
}

/**
 * Încarcă fotografia prin `<img>` (aplică sigur orientarea EXIF pe iPhone),
 * o redimensionează și o întoarce ca `{ mimeType: "image/jpeg", data }` (base64).
 */
export async function encodeRecipePhoto(file: Blob): Promise<RecipePhotoInput> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    try {
      await img.decode();
    } catch {
      throw new UserError("Nu am putut deschide una dintre fotografii. Încearcă altă imagine.");
    }
    const { width, height } = fitRecipePhoto(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new UserError("Nu am putut pregăti fotografia. Încearcă din nou.");
    ctx.drawImage(img, 0, 0, width, height);

    const attempts: Blob[] = [];
    for (const q of RECIPE_PHOTO_QUALITIES) {
      const blob = await canvasToJpeg(canvas, q);
      if (!blob || blob.size === 0) continue;
      attempts.push(blob);
      if (blob.size <= RECIPE_PHOTO_TARGET_BYTES) break;
    }
    const chosen = pickRecipeEncoding(attempts);
    if (!chosen) {
      throw new UserError("Una dintre fotografii este prea mare. Încearcă o poză mai mică sau mai puține imagini.");
    }
    return {
      mimeType: "image/jpeg",
      data: bytesToBase64(new Uint8Array(await chosen.arrayBuffer())),
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}
