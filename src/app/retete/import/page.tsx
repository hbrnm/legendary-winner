"use client";

import { Suspense, useEffect, useRef, useState, type ChangeEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AppShell } from "@/components/app/shell";
import { useApp } from "@/components/app/app-provider";
import { useLanguage } from "@/components/app/language-provider";
import { useAction } from "@/components/app/hooks";
import { RecipeEditor } from "@/components/recipes/recipe-editor";
import { Button } from "@/components/ui/button";
import { Field, Input, Segmented, TextArea } from "@/components/ui/fields";
import { Camera, ImageIcon, X } from "@/components/ui/icons";
import { Spinner, PageHeader } from "@/components/ui/misc";
import { callImportRecipe, callReadRecipe, callTranslateRecipe } from "@/lib/supabase/client";
import { looksForeign } from "@/lib/domain/recipe-import";
import { encodeRecipePhoto } from "@/lib/recipe-photo-import";
import { productMap } from "@/lib/services/queries";
import {
  RECIPE_PHOTO_MAX_COUNT,
  draftFromLink,
  draftFromPastedText,
  draftFromPhotos,
  firstWorking,
  myMemoryTranslator,
  prepareImport,
  serverTranslator,
  sharedImport,
  translateDraft,
  type PreparedImport,
} from "@/lib/services/recipe-import";
import type { EditorSource } from "@/components/recipes/recipe-editor";

type Mode = "link" | "text" | "photo";

interface SelectedPhoto {
  id: string;
  file: File;
  url: string;
}

/**
 * „Importă rețetă” (.tasks/009, etapa 3): linkul unei pagini cu rețetă (prin
 * serverul aplicației, doar cu cont), textul lipit (în telefon, și offline)
 * sau fotografii cu ingredientele și pașii (1–4 poze, prin server, doar cu cont).
 * Rețeta citită se deschide în formular, pentru verificare și salvare. Pe
 * Android, „Partajează” → Cămara aduce aici linkul (citit direct) sau textul.
 */
function Importer() {
  const router = useRouter();
  const params = useSearchParams();
  const { mode: appMode, ctx } = useApp();
  const { locale } = useLanguage();
  const tr = (ro: string, en: string) => (locale === "en" ? en : ro);
  const { run, busy } = useAction();
  const [shared] = useState(() => sharedImport(params));
  const [mode, setMode] = useState<Mode>(shared?.mode ?? "link");
  const [link, setLink] = useState(shared?.mode === "link" ? shared.link : "");
  const [text, setText] = useState(shared?.mode === "text" ? shared.text : "");
  const [photos, setPhotos] = useState<SelectedPhoto[]>([]);
  const [photoLimitNote, setPhotoLimitNote] = useState<string | null>(null);
  const [ready, setReady] = useState<{ prepared: PreparedImport; source: EditorSource } | null>(null);
  const [translating, setTranslating] = useState(false);
  const cloudWorks = appMode === "cloud";
  const autoRead = useRef(shared?.mode === "link");
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const photoUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    photoUrlsRef.current = photos.map((p) => p.url);
  }, [photos]);

  useEffect(() => {
    return () => {
      for (const u of photoUrlsRef.current) URL.revokeObjectURL(u);
    };
  }, []);

  // Linkul partajat se citește singur, o dată, după ce aplicația e gata; parametrii dispar din adresă.
  useEffect(() => {
    if (shared) router.replace("/retete/import/");
  }, [shared, router]);

  function onPickFiles(e: ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (picked.length === 0) return;
    const room = RECIPE_PHOTO_MAX_COUNT - photos.length;
    if (room <= 0) {
      setPhotoLimitNote(
        tr(
          `Poți adăuga cel mult ${RECIPE_PHOTO_MAX_COUNT} fotografii pentru o rețetă.`,
          `You can add up to ${RECIPE_PHOTO_MAX_COUNT} photos for one recipe.`,
        ),
      );
      return;
    }
    const next = picked.slice(0, room).map((file) => ({
      id: crypto.randomUUID(),
      file,
      url: URL.createObjectURL(file),
    }));
    setPhotoLimitNote(
      picked.length > room
        ? tr(
            `Am păstrat doar primele ${RECIPE_PHOTO_MAX_COUNT} fotografii.`,
            `Kept only the first ${RECIPE_PHOTO_MAX_COUNT} photos.`,
          )
        : null,
    );
    setPhotos((prev) => [...prev, ...next].slice(0, RECIPE_PHOTO_MAX_COUNT));
  }

  function removePhoto(id: string) {
    const target = photos.find((p) => p.id === id);
    if (target) URL.revokeObjectURL(target.url);
    setPhotos((prev) => prev.filter((p) => p.id !== id));
    setPhotoLimitNote(null);
  }

  async function read(how: Mode = mode, value: string = how === "link" ? link : text) {
    const result = await run(async (ctx) => {
      const original =
        how === "link"
          ? await draftFromLink(value, callImportRecipe)
          : how === "photo"
            ? await draftFromPhotos(await Promise.all(photos.map((p) => encodeRecipePhoto(p.file))), callReadRecipe)
            : draftFromPastedText(value);
      // Rețetele în altă limbă se traduc în română (.tasks/012).
      setTranslating(looksForeign(original));
      // Cu cont: Gemini prin server (traducere mai bună), cu MyMemory de rezervă; fără cont, doar MyMemory.
      const translator = cloudWorks ? firstWorking(serverTranslator(callTranslateRecipe), myMemoryTranslator()) : myMemoryTranslator();
      const { draft, translation } = await translateDraft(original, translator).finally(() => setTranslating(false));
      const prepared = { ...(await prepareImport(ctx, draft)), translation };
      return { prepared, source: { products: await productMap(ctx.db, ctx.householdId), recipe: null, ingredients: [], steps: [] } };
    });
    if (result) setReady(result);
  }

  useEffect(() => {
    if (!autoRead.current || !ctx || !cloudWorks) return;
    autoRead.current = false;
    void read("link", link);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- doar la pornire, cu linkul primit
  }, [ctx, cloudWorks]);

  if (ready) return <RecipeEditor id={null} isGlobal={false} source={ready.source} imported={ready.prepared} onBack={() => setReady(null)} />;

  const canSubmit =
    mode === "link" ? cloudWorks && Boolean(link.trim()) : mode === "photo" ? cloudWorks && photos.length > 0 : Boolean(text.trim());

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void read();
      }}
    >
      <PageHeader variant="compact" back={{ onClick: () => router.back(), label: tr("Înapoi", "Back") }} title={tr("Importă rețetă", "Import a recipe")} />

      <Segmented<Mode>
        label={tr("De unde iei rețeta", "Recipe source")}
        value={mode}
        onChange={setMode}
        options={[
          { value: "link", label: "Link" },
          { value: "text", label: tr("Text", "Text") },
          { value: "photo", label: tr("Foto", "Photo") },
        ]}
      />

      <div className="mt-4 flex flex-col gap-4">
        {mode === "link" ? (
          <>
            <Field label={tr("Linkul rețetei", "Recipe link")} htmlFor="import-link" hint={tr("Merge cu site-urile de rețete. Pentru Instagram, TikTok sau Facebook, copiază descrierea și lipește-o la „Text”.", "Works with recipe websites. For Instagram, TikTok, or Facebook, copy the description and paste it under “Text”.")}>
              <Input id="import-link" type="url" inputMode="url" placeholder="https://" value={link} onChange={(e) => setLink(e.target.value)} disabled={!cloudWorks} />
            </Field>
            {!cloudWorks && <p className="rounded-2xl bg-info-soft px-3 py-2 text-sm text-info">{tr("Importul din link merge când ești conectat cu cont. Până atunci, lipește textul rețetei la „Text”.", "Importing from a link requires a signed-in account. Until then, paste the recipe text under “Text”.")}</p>}
          </>
        ) : mode === "text" ? (
          <Field label={tr("Textul rețetei", "Recipe text")} htmlFor="import-text" hint={tr("Pune numele pe primul rând, apoi ingredientele și pașii. Merge și fără internet.", "Put the name on the first line, followed by the ingredients and steps. Works offline too.")}>
            <TextArea id="import-text" value={text} onChange={(e) => setText(e.target.value)} className="min-h-64" maxLength={20000} />
          </Field>
        ) : (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-ink-2">
              {tr(
                `Adaugă 1–${RECIPE_PHOTO_MAX_COUNT} fotografii clare ale rețetei (ingredientele și pașii). Nu păstrăm pozele pe server.`,
                `Add 1–${RECIPE_PHOTO_MAX_COUNT} clear photos of the recipe (ingredients and steps). We don't store photos on the server.`,
              )}
            </p>
            <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} onChange={onPickFiles} />
            <input ref={galleryRef} type="file" accept="image/*" multiple className="sr-only" tabIndex={-1} onChange={onPickFiles} />
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <Button
                type="button"
                variant="secondary"
                block
                disabled={!cloudWorks || busy || photos.length >= RECIPE_PHOTO_MAX_COUNT}
                onClick={() => cameraRef.current?.click()}
              >
                <Camera size={20} />
                {tr("Fă poză", "Take photo")}
              </Button>
              <Button
                type="button"
                variant="secondary"
                block
                disabled={!cloudWorks || busy || photos.length >= RECIPE_PHOTO_MAX_COUNT}
                onClick={() => galleryRef.current?.click()}
              >
                <ImageIcon size={20} />
                {tr("Alege din galerie", "Choose from gallery")}
              </Button>
            </div>
            {!cloudWorks && (
              <p className="rounded-2xl bg-info-soft px-3 py-2 text-sm text-info">
                {tr(
                  "Importul din fotografie merge când ești conectat cu cont. Până atunci, lipește textul rețetei la „Text”.",
                  "Importing from a photo requires a signed-in account. Until then, paste the recipe text under “Text”.",
                )}
              </p>
            )}
            {photoLimitNote && (
              <p role="status" className="rounded-2xl bg-warn-soft px-3 py-2 text-sm text-warn">
                {photoLimitNote}
              </p>
            )}
            {photos.length > 0 && (
              <div className="flex flex-col gap-2">
                <p className="text-xs font-medium text-ink-2">
                  {tr(`${photos.length} / ${RECIPE_PHOTO_MAX_COUNT} fotografii alese`, `${photos.length} / ${RECIPE_PHOTO_MAX_COUNT} photos selected`)}
                </p>
                <ul className="grid grid-cols-2 gap-3" aria-label={tr("Fotografii selectate", "Selected photos")}>
                  {photos.map((photo, index) => (
                    <li key={photo.id} className="relative aspect-[4/3] overflow-hidden rounded-2xl border border-line bg-surface-2">
                      {/* eslint-disable-next-line @next/next/no-img-element -- previzualizare locală din telefon */}
                      <img src={photo.url} alt={tr(`Fotografia ${index + 1}`, `Photo ${index + 1}`)} className="h-full w-full object-cover" />
                      <span className="pointer-events-none absolute bottom-1.5 left-1.5 rounded-full bg-surface/90 px-2 py-0.5 text-xs font-medium text-ink">
                        {index + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => removePhoto(photo.id)}
                        disabled={busy}
                        aria-label={tr(`Scoate fotografia ${index + 1}`, `Remove photo ${index + 1}`)}
                        className="absolute right-1 top-1 flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface/95 text-ink shadow-card hover:bg-surface disabled:opacity-50"
                      >
                        <X size={18} />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
        <Button type="submit" block size="lg" disabled={busy || !canSubmit}>
          {busy ? (translating ? tr("Traduc rețeta…", "Translating recipe…") : tr("Citesc rețeta…", "Reading recipe…")) : tr("Citește rețeta", "Read recipe")}
        </Button>
      </div>
    </form>
  );
}

export default function Page() {
  return (
    <AppShell>
      <Suspense fallback={<Spinner />}>
        <Importer />
      </Suspense>
    </AppShell>
  );
}
