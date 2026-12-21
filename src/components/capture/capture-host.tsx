"use client";

import { lazy, Suspense, useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { BasketIcon, Camera, Check, ChevronDown, Copy, PurseIcon, ReceiptIcon } from "@/components/ui/icons";
import { useAction, useData } from "@/components/app/hooks";
import { useApp } from "@/components/app/app-provider";
import { useLanguage } from "@/components/app/language-provider";
import { AddButton, Button } from "@/components/ui/button";
import { Input, LabeledInput, LabeledSelect } from "@/components/ui/fields";
import { Sheet } from "@/components/ui/sheet";
import { Spinner } from "@/components/ui/misc";
import { ProductSearch } from "@/components/shopping/product-search";
import { createExpense } from "@/lib/services/expenses";
import { addItem, createList } from "@/lib/services/shopping";
import { owned, visible } from "@/lib/services/queries";
import { EXPENSE_CATEGORIES, type ExpenseCategoryId } from "@/lib/domain/expense-categories";
import { parseMoney } from "@/lib/domain/money";
import { formatShortDate, toISODate } from "@/lib/domain/dates";
import { now } from "@/lib/clock";
import type { PurchaseSource, UnitCode } from "@/lib/domain/types";
import { capturePlaces, shortcutCategory, type ExpenseShortcut, actionContext } from "./model";
import { PantryItemSheet } from "@/components/pantry/pantry-item-sheet";
import { ListActionsSheet } from "@/components/shopping/list-actions-sheet";
import { ListImportSheet } from "@/components/shopping/list-import-sheet";
import { useActiveShoppingList } from "@/components/shopping/active-list-provider";
import { dispatchCapture, type CaptureRequest } from "./events";

const ReceiptCapture = lazy(() => import("@/components/shopping/receipt-capture").then(m => ({ default: m.ReceiptCapture })));
const SHORTCUTS: { id: ExpenseShortcut; name: string }[] = [
  { id: "supermarket", name: "Supermarket" }, { id: "piata", name: "Piață" },
  { id: "locuinta", name: "Casă & Utilități" }, { id: "altele", name: "Altele" },
];
const chip = "inline-flex shrink-0 items-center rounded-full text-sm focus-visible:outline-2 focus-visible:outline-brand focus-visible:-outline-offset-2 transition-colors duration-150 ease-out";
const compactChip = `${chip} min-h-11 px-3`;

function QuickAction({ icon, title, description, onClick, primary = false }: {
  icon: ReactNode;
  title: string;
  description: string;
  onClick: () => void;
  primary?: boolean;
}) {
  const descriptionId = useId();
  return (
    <button
      type="button"
      aria-label={title}
      aria-describedby={descriptionId}
      onClick={onClick}
      className={`group flex min-h-[76px] w-full items-center gap-3 rounded-[24px] p-3 text-left transition duration-150 ease-out active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${primary
        ? "bg-brand text-brand-ink shadow-card hover:brightness-[1.03]"
        : "bg-surface-2 text-ink hover:bg-surface-container-high"}`}
    >
      <span className={`flex size-12 shrink-0 items-center justify-center rounded-[17px] ${primary ? "bg-brand-ink/10 text-brand-ink" : "bg-surface-container text-brand"}`}>
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold leading-5">{title}</span>
        <span id={descriptionId} className={`mt-1 block text-xs leading-4 ${primary ? "text-brand-ink/75" : "text-ink-2"}`}>{description}</span>
      </span>
    </button>
  );
}

/** One capture host per visible application shell; every entry point uses it. */
export function CaptureHost({ inlineTarget }: { inlineTarget?: HTMLElement | null } = {}) {
  const { familyBudgetEnabled, ctx } = useApp();
  const { locale, currency } = useLanguage();
  const tr = (ro: string, en: string) => (locale === "en" ? en : ro);
  const { run, busy } = useAction();
  const router = useRouter();
  const pathname = usePathname();
  const context = actionContext(pathname);
  const {activeListId,selectList,ready} = useActiveShoppingList();
  const [pantryOpen,setPantryOpen] = useState(false);
  const [copyOpen, setCopyOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const creatingList = useRef(false);
  const [captureVersion,setCaptureVersion] = useState(0);
  const [cameraFile,setCameraFile] = useState<File|null>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const fabRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  const [request, setRequest] = useState<CaptureRequest | null>(null);
  const [menu, setMenu] = useState(false);
  const [amount, setAmount] = useState("");
  const [place, setPlace] = useState("");
  const [retailerId, setRetailerId] = useState<string | null>(null);
  const [freePlace, setFreePlace] = useState(false);
  const [source, setSource] = useState<PurchaseSource | null>(null);
  const [shortcut, setShortcut] = useState<ExpenseShortcut | null>(null);
  const [category, setCategory] = useState<ExpenseCategoryId>("altele");
  const [note, setNote] = useState("");
  const today = toISODate(now());
  const [date, setDate] = useState(today);
  const [showDate, setShowDate] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [listId, setListId] = useState("");
  const [error, setError] = useState<"amount" | "date" | null>(null);
  const expenseFormId = useId();
  const amountInput = useRef<HTMLInputElement>(null);
  const saving = useRef(false);
  const data = useData(async ctx => {
    const [retailers, expenses, lists] = await Promise.all([
      visible(ctx.db, "retailers", ctx.householdId), owned(ctx.db, "manual_expenses", ctx.householdId), owned(ctx.db, "shopping_lists", ctx.householdId),
    ]);
    return { householdId:ctx.householdId, places: capturePlaces(retailers, expenses), lists: lists.filter(l => !l.archived_at).sort((a,b) => b.updated_at.localeCompare(a.updated_at)) };
  });

  const safeData = data?.householdId === ctx?.householdId ? data : undefined;
  const openCapture = useCallback((detail:CaptureRequest,file?:File)=>{
      if (!detail || !["manual", "scan", "shopping"].includes(detail.mode) || saving.current) return;
      setCameraFile(file??null);setCaptureVersion(version=>version+1);
      if (detail.mode === "manual" && detail.listId) {
        setMenu(false); setRequest(null);
        window.dispatchEvent(new CustomEvent("camara:checkout", {detail:{listId:detail.listId}}));
        return;
      }
      setMenu(false); setRequest(detail); setError(null); setAmount(""); setPlace(""); setRetailerId(null);
      setFreePlace(false); setSource(null); setCategory("altele"); setShortcut(null); setNote(""); setDate(toISODate(now())); setListId(detail.listId ?? "");
      setShowDate(false); setShowDetails(false);
  },[]);
  useEffect(() => {
    const open=(event:Event)=>openCapture((event as CustomEvent<CaptureRequest>).detail);
    window.addEventListener("camara:capture", open);
    return () => window.removeEventListener("camara:capture", open);
  }, [openCapture]);

  useEffect(()=>{
    const open=menu||request!==null||pantryOpen||copyOpen||importOpen;
    if(wasOpen.current&&!open){
      const frame=requestAnimationFrame(()=>{if(!document.querySelector('dialog[open]'))fabRef.current?.focus();});
      wasOpen.current=open;
      return ()=>cancelAnimationFrame(frame);
    }
    wasOpen.current=open;
  },[menu,request,pantryOpen,copyOpen,importOpen]);

  const createDatedList = useCallback(async () => {
    if (creatingList.current) return;
    creatingList.current = true;
    setMenu(false);
    try {
      const datedName = `${tr("Cumpărături", "Shopping")} ${formatShortDate(toISODate(now()))}`;
      const newId = await run((ctx) => createList(ctx, { name: datedName }), tr("Am creat lista.", "List created."));
      if (newId) {
        selectList(newId);
        router.push(`/cumparaturi/lista/?id=${newId}`);
      }
    } finally {
      creatingList.current = false;
    }
  }, [run, selectList, router]);

  useEffect(() => {
    const openCopy = () => setCopyOpen(true);
    const createNew = () => void createDatedList();
    window.addEventListener("camara:list-copy", openCopy);
    window.addEventListener("camara:list-new", createNew);
    return () => {
      window.removeEventListener("camara:list-copy", openCopy);
      window.removeEventListener("camara:list-new", createNew);
    };
  }, [createDatedList]);

  function close() { if (!saving.current) { setRequest(null); setCameraFile(null); setError(null); } }
  async function saveExpense() {
    if (saving.current || !familyBudgetEnabled) return;
    const value = parseMoney(amount);
    if (value == null || value <= 0) {
      setError("amount");
      amountInput.current?.focus();
      return;
    }
    if (!date || date > today) {
      setError("date");
      setShowDate(true);
      document.getElementById(`${expenseFormId}-date`)?.focus();
      return;
    }
    setError(null);
    const description = note.trim() || place.trim() || EXPENSE_CATEGORIES.find(c => c.id === category)!.name;
    saving.current = true;
    try {
      const ok = await run(async ctx => {
        await createExpense(ctx, { amount: value, description, spent_on: date, category_id: category, place_name: place.trim() || null, retailer_id: retailerId, source, note: note.trim() || null });
        return true;
      }, tr("Am salvat cheltuiala.", "Expense saved."));
      if (ok) {setRequest(null);setCameraFile(null);setError(null);}
    } finally { saving.current = false; }
  }
  const fabLabel = context === 'recipes' ? tr('Acțiuni rețete', 'Recipe actions') : context === 'pantry' ? tr('Adaugă în cămară', 'Add to pantry') : context === 'budget' ? tr('Acțiuni buget', 'Budget actions') : context === 'shopping' ? tr('Acțiuni cumpărături', 'Shopping actions') : tr('Adaugă rapid', 'Quick add');
  const menuTitle = context === 'recipes' ? tr('Rețete', 'Recipes') : context === 'budget' ? tr('Buget', 'Budget') : context === 'shopping' ? tr('Cumpărături', 'Shopping') : tr('Adaugă rapid', 'Quick add');
  const trigger = context && !request && !menu && !pantryOpen && !copyOpen && !importOpen && (
    <AddButton
      ref={fabRef}
      className={inlineTarget ? "app-capture-inline" : "app-capture-fab"}
      aria-label={fabLabel}
      onClick={() => context === "pantry" ? setPantryOpen(true) : setMenu(true)}
    />
  );
  return <>
    <input ref={cameraInput} type="file" accept="image/*" capture="environment" className="hidden" tabIndex={-1} aria-hidden="true" data-testid="camera-rapida" onChange={e=>{
      const file=e.target.files?.[0];e.target.value='';
      if(!file)return;
      openCapture({mode:'scan'},file);
    }}/>
    {inlineTarget ? createPortal(trigger, inlineTarget) : inlineTarget === undefined && trigger}
    {pantryOpen&&<PantryItemSheet onClose={()=>setPantryOpen(false)}/>}
    {copyOpen&&<ListActionsSheet open={copyOpen} onClose={()=>setCopyOpen(false)}/>}
    {importOpen&&<ListImportSheet open={importOpen} onClose={()=>setImportOpen(false)}/>}
    <Sheet
      open={menu}
      onClose={() => setMenu(false)}
      title={menuTitle}
      description={context === "home" ? tr("Alege ce vrei să adaugi în Cămara.", "Choose what you want to add to Cămara.") : tr("Alege acțiunea pe care vrei să o faci.", "Choose the action you want to take.")}
      variant="quick-actions"
    >
      <div className="flex flex-col gap-3 pb-2">
        {context === "recipes" ? <>
          <QuickAction icon={<ReceiptIcon size={22} />} title={tr("Adaugă rețetă nouă", "Add new recipe")} description={tr("Creează o rețetă proprie", "Create your own recipe")} onClick={() => { setMenu(false); router.push("/retete/editare/"); }} primary />
          <QuickAction icon={<Copy size={22} />} title={tr("Importă rețetă", "Import recipe")} description={tr("Adaugă o rețetă dintr-o sursă existentă", "Add a recipe from an existing source")} onClick={() => { setMenu(false); router.push("/retete/import/"); }} />
        </> : context === "shopping" ? <>
          {pathname.startsWith("/cumparaturi/lista") && (
            <QuickAction icon={<BasketIcon size={22} />} title={tr("Adaugă pe listă", "Add to list")} description={tr("Caută și adaugă produse", "Search and add items")} onClick={() => dispatchCapture({mode:"shopping",listId:new URLSearchParams(window.location.search).get("id")??undefined})} primary />
          )}
          <QuickAction icon={<BasketIcon size={22} />} title={tr("Listă nouă", "New list")} description={tr("Începe o listă de cumpărături", "Start a shopping list")} onClick={createDatedList} primary={!pathname.startsWith("/cumparaturi/lista")} />
          <QuickAction icon={<Copy size={22} />} title={tr("Copiază o listă mai veche", "Copy an older list")} description={tr("Pornește de la cumpărături anterioare", "Start from previous shopping")} onClick={() => { setMenu(false); setCopyOpen(true); }} />
          <QuickAction icon={<ReceiptIcon size={22} />} title={tr("Importă listă", "Import list")} description={tr("Încarcă o listă existentă", "Load an existing list")} onClick={() => { setMenu(false); setImportOpen(true); }} />
        </> : <>
          {context !== "budget" && (
            <QuickAction icon={<BasketIcon size={22} />} title={tr("Adaugă pe listă", "Add to list")} description={tr("Adaugă produse de cumpărat", "Add items to buy")} onClick={() => dispatchCapture({mode:"shopping",listId:pathname.startsWith("/cumparaturi/lista") ? new URLSearchParams(window.location.search).get("id")??undefined : undefined})} />
          )}
          <QuickAction icon={<PurseIcon size={22} />} title={tr("Adaugă cheltuială", "Add expense")} description={tr("Înregistrează o cumpărătură", "Record a purchase")} onClick={() => dispatchCapture({mode:"manual"})} primary />
          {context === "budget" ? (
            <QuickAction icon={<ReceiptIcon size={22} />} title={tr("Adaugă venit", "Add income")} description={tr("Înregistrează un venit nou", "Record new income")} onClick={() => { setMenu(false); window.dispatchEvent(new Event("camara:income")); }} />
          ) : context === "home" ? (
            <QuickAction icon={<Camera size={22} />} title={tr("Scanează bon", "Scan receipt")} description={tr("Extrage automat produsele și totalul", "Automatically extract items and total")} onClick={() => { cameraInput.current?.click(); setMenu(false); }} />
          ) : null}
        </>}
      </div>
    </Sheet>
    <Sheet
      open={request !== null}
      onClose={close}
      title={request?.mode === "shopping" ? tr("Adaugă pe listă", "Add to list") : tr("Cheltuială", "Expense")}
      compact={request?.mode === "manual"}
      footer={
        request?.mode === "manual" ? (
          <Button block type="submit" form={expenseFormId} disabled={busy || !familyBudgetEnabled}>
            {tr("Salvează", "Save")}
          </Button>
        ) : undefined
      }
    >
      {request?.mode === "scan" && <div className="mb-4 flex rounded-full bg-surface-2 p-1" role="group" aria-label={tr("Metoda de înregistrare", "Entry method")}>
        <button type="button" aria-pressed={false} className={`${chip} min-h-12 flex-1 justify-center px-4 text-ink-2`} disabled={busy} onClick={() => {setCameraFile(null);if(request.listId) dispatchCapture({mode:"manual",listId:request.listId}); else setRequest({...request,mode:"manual"});}}>{tr("Introducere manuală", "Manual entry")}</button>
        <button type="button" aria-pressed={true} className={`${chip} min-h-12 flex-1 justify-center bg-brand px-4 text-brand-ink`} disabled={busy}><ReceiptIcon size={17} className="mr-1" /> {tr("Scanează bon", "Scan receipt")}</button>
      </div>}
      {request?.mode === "manual" && <form id={expenseFormId} noValidate onSubmit={e => {e.preventDefault(); void saveExpense();}} className="flex flex-col gap-2 sm:gap-3">
        {!familyBudgetEnabled && <p role="status" className="text-sm text-ink-2">{tr("Cheltuielile familiei vor fi disponibile după actualizarea și sincronizarea gospodăriei.", "Family expenses will be available after updating and syncing the household.")}</p>}
        <div className="grid items-start gap-2 min-[350px]:grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)]">
          <div className="min-w-0 flex flex-col gap-1.5">
            <label htmlFor={`${expenseFormId}-amount`} className="text-sm font-medium text-ink-2">{tr(`Sumă (${currency})`, `Amount (${currency})`)}</label>
            <Input ref={amountInput} id={`${expenseFormId}-amount`} autoFocus inputMode="decimal" enterKeyHint="next" value={amount}
              onChange={e => { setAmount(e.target.value); if (error === "amount") setError(null); }}
              onKeyDown={e => {
                if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
                e.preventDefault();
                document.getElementById(`${expenseFormId}-description`)?.focus();
              }}
              placeholder="0,00" className="h-12! text-[32px] font-semibold leading-tight tabular-nums sm:h-14!" aria-invalid={error === "amount" || undefined}
              aria-describedby={error === "amount" ? `${expenseFormId}-amount-error` : undefined} />
            {error === "amount" && <p id={`${expenseFormId}-amount-error`} role="alert" className="text-sm text-accent">{tr("Scrie o sumă mai mare decât zero, cu cel mult două zecimale.", "Enter an amount greater than zero, with up to two decimals.")}</p>}
          </div>
          <LabeledInput id={`${expenseFormId}-description`} label={tr("Pe ce ai cheltuit?", "What did you spend on?")} placeholder={tr("Ex. pâine și lapte", "e.g. bread and milk")} maxLength={120}
            value={note} onChange={e => setNote(e.target.value)} className="h-12! min-w-0 sm:h-14!" enterKeyHint="next"
            onKeyDown={e => {
              if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
              e.preventDefault();
              document.getElementById(`${expenseFormId}-category`)?.focus();
          }} />
        </div>
        <div className="space-y-1">
          <p className="text-sm font-medium text-ink-2">{tr("Categorii rapide", "Quick categories")}</p>
          <div className="flex gap-1.5 overflow-x-auto py-0.5" role="group" aria-label={tr("Categorii rapide", "Quick categories")}>
            {SHORTCUTS.map((item) => {
              const selected = category === shortcutCategory(item.id) && (category !== "alimentatie" || shortcut === item.id);
              return (
                <button
                  type="button"
                  key={item.id}
                  aria-pressed={selected}
                  className={`${compactChip} gap-1 ${selected ? "bg-brand text-brand-ink" : "bg-surface-2 text-ink"}`}
                  onClick={() => {
                    setShortcut(item.id);
                    setCategory(shortcutCategory(item.id));
                    if (item.id === "supermarket" || item.id === "piata") setSource(item.id);
                  }}
                >
                  {selected && <Check size={14} className="shrink-0" aria-hidden />}
                  {locale === "en" ? ({ supermarket: "Supermarket", piata: "Market", locuinta: "Home & Utilities", altele: "Other" } as const)[item.id] : item.name}
                </button>
              );
            })}
          </div>
          <LabeledSelect id={`${expenseFormId}-category`} label={tr("Toate categoriile", "All categories")} className="min-h-11! py-2!" value={category} onChange={e => {setCategory(e.target.value as ExpenseCategoryId);setShortcut(null);}}>{EXPENSE_CATEGORIES.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</LabeledSelect>
        </div>
        <div className="flex flex-wrap items-center gap-x-2">
          <Button size="auto" variant="secondary" aria-label={`${tr("Schimbă data plății", "Change payment date")} (${date === today ? tr("Azi", "Today") : date ? formatShortDate(date) : tr("fără dată", "no date")})`} aria-expanded={showDate} onClick={() => setShowDate(!showDate)}>
            {date === today ? tr("Azi", "Today") : date ? formatShortDate(date) : tr("Alege data", "Choose date")}<ChevronDown size={16} aria-hidden />
          </Button>
          <Button size="auto" variant="ghost" aria-expanded={showDetails} onClick={() => setShowDetails(!showDetails)}>{tr("Mai multe detalii", "More details")} <ChevronDown size={16} className={showDetails ? "rotate-180" : undefined} aria-hidden /></Button>
        </div>
        {showDate && <LabeledInput id={`${expenseFormId}-date`} label={tr("Data plății", "Payment date")} type="date" autoFocus max={today} value={date} className="h-11! min-w-0" onChange={e => {setDate(e.target.value); if (error === "date") setError(null);}} error={error === "date" ? tr("Alege data plății, până astăzi.", "Choose a payment date up to today.") : undefined} />}
        {showDetails && <div className="space-y-2">
          <div><p className="text-sm font-medium text-ink-2">{tr("Magazin / Loc", "Store / Place")}</p><div className="flex gap-1.5 overflow-x-auto py-1">
            {safeData?.places.map(p => <button type="button" key={p.key} aria-pressed={place === p.name} className={`${compactChip} ${place === p.name ? "bg-brand text-brand-ink" : "bg-surface-2 text-ink"}`} onClick={() => {setPlace(p.name);setRetailerId(p.retailerId);setSource(p.source);setFreePlace(false);}}>{p.name}</button>)}
            <button type="button" className={`${compactChip} bg-surface-2 text-ink`} onClick={() => {setFreePlace(true);setRetailerId(null);setPlace("");}}>{tr("+ Alt loc", "+ Other place")}</button>
          </div>{freePlace && <LabeledInput label={tr("Numele locului", "Place name")} value={place} onChange={e => setPlace(e.target.value)} maxLength={120} className="h-11!" autoFocus />}</div>
          <Button size="auto" variant="ghost" icon={<ReceiptIcon size={17} />} disabled={busy} onClick={() => setRequest({...request,mode:"scan"})}>{tr("Scanează bon", "Scan receipt")}</Button>
        </div>}
      </form>}
      {request?.mode === "scan" && <Suspense fallback={<Spinner />}><ReceiptCapture key={captureVersion} embedded initialFile={cameraFile??undefined} autoRead={!!cameraFile} initialListId={request.listId} onSaved={savedListId => {setRequest(null); setCameraFile(null); if(savedListId) router.push(`/cumparaturi/lista/?id=${savedListId}`);}} /></Suspense>}
      {request?.mode === "shopping" && <div className="space-y-4">
        <LabeledSelect disabled={!ready || !safeData} label={tr("Lista de cumpărături", "Shopping list")} value={listId || (activeListId ?? safeData?.lists[0]?.id) || ""} onChange={e => {setListId(e.target.value);selectList(e.target.value);}}>{safeData?.lists.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}<option value="nou">{tr("+ Listă nouă", "+ New list")}</option></LabeledSelect>
        {ready && safeData ? <ProductSearch autoFocus inline placeholder={tr("Adaugă pe listă: ex. lapte", "Add to list: e.g. milk")} onPick={picked => { if (saving.current) return; saving.current = true; void run(async ctx => {const chosen = listId === "nou" ? null : listId || (activeListId ?? safeData?.lists[0]?.id); const id = chosen || await createList(ctx,{name:tr("Cumpărături", "Shopping")}); await addItem(ctx,id,{product_id:picked.product?.id ?? null,name:picked.product ? undefined : picked.parsed.text,quantity:picked.parsed.quantity,unit:picked.parsed.unit as UnitCode | null}); return id;},tr("Am adăugat produsul pe listă.", "Added item to list.")).then(id => {if(id) {setRequest(null);router.push(`/cumparaturi/lista/?id=${id}`);}}).finally(() => {saving.current=false;});}} /> : <Spinner />}
      </div>}
    </Sheet>
  </>;
}
