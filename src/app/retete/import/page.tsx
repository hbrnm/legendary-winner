"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AppShell } from "@/components/app/shell";
import { useApp } from "@/components/app/app-provider";
import { useLanguage } from "@/components/app/language-provider";
import { useAction } from "@/components/app/hooks";
import { RecipeEditor } from "@/components/recipes/recipe-editor";
import { Button } from "@/components/ui/button";
import { Field, Input, Segmented, TextArea } from "@/components/ui/fields";
import { Spinner, PageHeader } from "@/components/ui/misc";
import { callImportRecipe, callTranslateRecipe } from "@/lib/supabase/client";
import { looksForeign } from "@/lib/domain/recipe-import";
import { productMap } from "@/lib/services/queries";
import { draftFromLink, draftFromPastedText, firstWorking, myMemoryTranslator, prepareImport, serverTranslator, sharedImport, translateDraft, type PreparedImport } from "@/lib/services/recipe-import";
import type { EditorSource } from "@/components/recipes/recipe-editor";

type Mode = "link" | "text";

/**
 * „Importă rețetă” (.tasks/009, etapa 3): linkul unei pagini cu rețetă (prin
 * serverul aplicației, doar cu cont) sau textul lipit (în telefon, și offline).
 * Rețeta citită se deschide în formular, pentru verificare și salvare. Pe
 * Android, „Partajează” → Cămara aduce aici linkul (citit direct) sau textul.
 */
function Importer() {
  const router = useRouter();
  const params = useSearchParams();
  const { mode: appMode, ctx } = useApp();
  const { locale } = useLanguage();
  const tr = (ro: string, en: string) => locale === "en" ? en : ro;
  const { run, busy } = useAction();
  const [shared] = useState(() => sharedImport(params));
  const [mode, setMode] = useState<Mode>(shared?.mode ?? "link");
  const [link, setLink] = useState(shared?.mode === "link" ? shared.link : "");
  const [text, setText] = useState(shared?.mode === "text" ? shared.text : "");
  const [ready, setReady] = useState<{ prepared: PreparedImport; source: EditorSource } | null>(null);
  const [translating, setTranslating] = useState(false);
  const linkWorks = appMode === "cloud";
  const autoRead = useRef(shared?.mode === "link");

  // Linkul partajat se citește singur, o dată, după ce aplicația e gata; parametrii dispar din adresă.
  useEffect(() => {
    if (shared) router.replace("/retete/import/");
  }, [shared, router]);
  async function read(how: Mode = mode, value: string = how === "link" ? link : text) {
    const result = await run(async (ctx) => {
      const original = how === "link" ? await draftFromLink(value, callImportRecipe) : draftFromPastedText(value);
      // Rețetele în altă limbă se traduc în română (.tasks/012).
      setTranslating(looksForeign(original));
      // Cu cont: Gemini prin server (traducere mai bună), cu MyMemory de rezervă; fără cont, doar MyMemory.
      const translator = linkWorks ? firstWorking(serverTranslator(callTranslateRecipe), myMemoryTranslator()) : myMemoryTranslator();
      const { draft, translation } = await translateDraft(original, translator).finally(() => setTranslating(false));
      const prepared = { ...(await prepareImport(ctx, draft)), translation };
      return { prepared, source: { products: await productMap(ctx.db, ctx.householdId), recipe: null, ingredients: [], steps: [] } };
    });
    if (result) setReady(result);
  }

  useEffect(() => {
    if (!autoRead.current || !ctx || !linkWorks) return;
    autoRead.current = false;
    void read("link", link);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- doar la pornire, cu linkul primit
  }, [ctx, linkWorks]);

  if (ready) return <RecipeEditor id={null} isGlobal={false} source={ready.source} imported={ready.prepared} onBack={() => setReady(null)} />;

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
        ]}
      />

      <div className="mt-4 flex flex-col gap-4">
        {mode === "link" ? (
          <>
            <Field label={tr("Linkul rețetei", "Recipe link")} htmlFor="import-link" hint={tr("Merge cu site-urile de rețete. Pentru Instagram, TikTok sau Facebook, copiază descrierea și lipește-o la „Text”.", "Works with recipe websites. For Instagram, TikTok, or Facebook, copy the description and paste it under “Text”.")}>
              <Input id="import-link" type="url" inputMode="url" placeholder="https://" value={link} onChange={(e) => setLink(e.target.value)} disabled={!linkWorks} />
            </Field>
            {!linkWorks && <p className="rounded-2xl bg-info-soft px-3 py-2 text-sm text-info">{tr("Importul din link merge când ești conectat cu cont. Până atunci, lipește textul rețetei la „Text”.", "Importing from a link requires a signed-in account. Until then, paste the recipe text under “Text”.")}</p>}
          </>
        ) : (
          <Field label={tr("Textul rețetei", "Recipe text")} htmlFor="import-text" hint={tr("Pune numele pe primul rând, apoi ingredientele și pașii. Merge și fără internet.", "Put the name on the first line, followed by the ingredients and steps. Works offline too.")}>
            <TextArea id="import-text" value={text} onChange={(e) => setText(e.target.value)} className="min-h-64" maxLength={20000} />
          </Field>
        )}
        <Button type="submit" block size="lg" disabled={busy || (mode === "link" ? !linkWorks || !link.trim() : !text.trim())}>
          {busy ? (translating ? tr("Traduc rețeta…", "Translating recipe…") : tr("Citesc rețeta…", "Reading recipe…"))  : tr("Citește rețeta", "Read recipe")}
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
