"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, FileText } from "@/components/ui/icons";
import { Card, PageTitle } from "@/components/ui/misc";
import { StandalonePage } from "@/components/ui/standalone-page";
import { useLanguage } from "@/components/app/language-provider";

interface GuideAction {
  title: string;
  steps: string[];
}

interface GuideLink {
  label: string;
  href: string;
}

interface GuideSection {
  id: string;
  title: string;
  summary: string;
  actions: GuideAction[];
  links: GuideLink[];
}

const GUIDE_SECTIONS: GuideSection[] = [
  {
    id: "primii-pasi",
    title: "1. Primii pași",
    summary: "Pornești imediat în modul demonstrativ sau îți creezi cont pentru a împărți listele cu familia.",
    actions: [
      {
        title: "Contul și gospodăria",
        steps: [
          "Deschide aplicația și alege modul demonstrativ dacă vrei doar să o încerci pe telefonul tău.",
          "Pentru sincronizare pe mai multe telefoane, creează un cont cu email și parolă, apoi dă un nume gospodăriei.",
        ],
      },
      {
        title: "Invitarea membrilor și rolurile",
        steps: [
          "Intră în Gospodărie la secțiunea Membri și generează un link de invitație.",
          "Trimite linkul persoanei din familie; proprietarul și administratorii pot gestiona membrii, iar membrii editează listele, rețetele și cămara.",
        ],
      },
      {
        title: "Instalarea pe telefon și folosirea fără internet",
        steps: [
          "Pe Android (Chrome), deschide meniul browserului și alege „Adaugă pe ecranul principal” sau „Instalează aplicația”.",
          "Pe iPhone (Safari), apasă butonul de partajare și alege „Adaugă la ecranul principal”.",
          "Odată deschisă, aplicația păstrează datele pe telefon și funcționează și fără internet.",
        ],
      },
    ],
    links: [
      { label: "Du-mă acolo: Gospodărie", href: "/gospodarie/" },
      { label: "Du-mă acolo: Autentificare", href: "/autentificare/?demo=0" },
    ],
  },
  {
    id: "cumparaturi",
    title: "2. Cumpărături",
    summary: "Faci lista rapid, o împarți pe raioane și bifezi produsele direct la raft.",
    actions: [
      {
        title: "Adăugarea pe listă",
        steps: [
          "Scrie produsul cu tot cu cantitate în câmpul de sus (de exemplu „2 kg roșii”) și apasă Adaugă.",
          "Poți organiza produsele pe raioane și magazine ca să le găsești mai ușor la cumpărături.",
        ],
      },
      {
        title: "Bifarea în magazin și prețul",
        steps: [
          "Când pui produsul în coș, bifează-l: elementul coboară jos, în zona strânsă.",
          "Poți nota prețul plătit sau prețul de la raft și poți alege varianta exactă (gramaj și marcă).",
        ],
      },
      {
        title: "Finalizarea, lista recurentă și anularea",
        steps: [
          "Apasă „Am plătit” când ai terminat cumpărăturile pentru a salva cheltuiala în istoric.",
          "Listele marcate ca recurente rămân pregătite pentru data viitoare.",
          "Dacă vrei să amâni un produs folosește „Pune deoparte”, iar dacă ai șters ceva din greșeală apasă „Anulează”.",
        ],
      },
    ],
    links: [{ label: "Du-mă acolo: Cumpărături", href: "/cumparaturi" }],
  },
  {
    id: "bonul",
    title: "3. Bonul",
    summary: "Citești bonul din fotografie sau prin dictare și potrivești fiecare linie cu produsele tale.",
    actions: [
      {
        title: "Fotografia bonului sau scrierea manuală",
        steps: [
          "Deschide „Citește bonul” și încarcă o fotografie clară, ajustând colțurile dacă este nevoie.",
          "Poți folosi și „Scrie sau dictează” dacă preferi să introduci produsele cu vocea sau din tastatură.",
        ],
      },
      {
        title: "Verificarea și potrivirea liniilor",
        steps: [
          "Verifică denumirea, cantitatea și prețul pe fiecare rând citit de pe bon.",
          "Apasă „Alege produsul” ca să legi rândul de un produs existent sau salvează-l „ca produs nou”.",
          "Produsele confirmate bifează lista și intră în istoric și în prețurile pe magazine.",
        ],
      },
    ],
    links: [{ label: "Du-mă acolo: Citește bonul", href: "/cumparaturi/bon" }],
  },
  {
    id: "retete-plan",
    title: "4. Rețete și planul meselor",
    summary: "Păstrezi rețetele preferate, le pui în planul săptămânii și trimiți ingredientele în listă.",
    actions: [
      {
        title: "Rețete, import și fotografii",
        steps: [
          "Adaugă o rețetă nouă sau import-o dintr-un link ori din text (cu traducere automată dacă este în altă limbă).",
          "Poți atașa o fotografie a preparatului și vezi costul estimat pe porție din prețurile cunoscute.",
        ],
      },
      {
        title: "Planul săptămânii și „Am gătit”",
        steps: [
          "Programează rețetele pe zile în Plan și generează lista de cumpărături cu ingredientele care lipsesc.",
          "După ce gătești, apasă „Am gătit” pentru a scădea automat ingredientele din cămară.",
        ],
      },
    ],
    links: [
      { label: "Du-mă acolo: Rețete", href: "/retete" },
      { label: "Du-mă acolo: Planul meselor", href: "/plan" },
    ],
  },
  {
    id: "buget-preturi",
    title: "5. Buget și prețuri",
    summary: "Urmărești cheltuielile gospodăriei și compari prețurile între magazine și piețe.",
    actions: [
      {
        title: "Bugetul și istoricul cumpărăturilor",
        steps: [
          "Stabilește un buget lunar sau săptămânal în secțiunea Buget.",
          "Cheltuielile se adună din cumpărăturile finalizate și din tranzacțiile adăugate direct, fără dublă numărare.",
          "Poți vedea oricând toate cumpărăturile anterioare în Istoric.",
        ],
      },
      {
        title: "Prețuri pe magazine și comparare",
        steps: [
          "Fiecare preț salvat la cumpărături sau de pe bon rămâne asociat magazinului sau pieței.",
          "În secțiunea Prețuri poți compara cât costă același produs în locuri diferite.",
        ],
      },
    ],
    links: [
      { label: "Du-mă acolo: Buget", href: "/buget" },
      { label: "Du-mă acolo: Prețuri", href: "/buget/preturi" },
      { label: "Du-mă acolo: Istoric", href: "/cumparaturi/istoric" },
    ],
  },
  {
    id: "camara",
    title: "6. Cămara",
    summary: "Știi ce ai prin casă, ce expiră curând și ce poți găti cu stocul actual.",
    actions: [
      {
        title: "Stocul și termenele de expirare",
        steps: [
          "Adaugă produsele în cămară, frigider sau congelator și notează termenul de expirare.",
          "Produsele care se apropie de termen sunt evidențiate ca să le folosești la timp.",
        ],
      },
      {
        title: "„Ce pot găti” și scăderea la gătit",
        steps: [
          "Folosește filtrul „Ce pot găti” ca să vezi rețetele pentru care ai deja ingredientele.",
          "Când apeși „Am gătit” pe o rețetă, cantitățile folosite se scad automat din cămară.",
        ],
      },
    ],
    links: [{ label: "Du-mă acolo: Cămara", href: "/camara" }],
  },
  {
    id: "intrebari",
    title: "7. Întrebări frecvente",
    summary: "Cum funcționează sincronizarea, actualizările, copia de siguranță și confidențialitatea.",
    actions: [
      {
        title: "Sincronizarea între membri și actualizările",
        steps: [
          "Dacă folosești un cont, modificările făcute offline se sincronizează automat când revine internetul.",
          "Când apare o versiune nouă a aplicației, vezi jos mesajul „Versiune nouă” — apasă „Reîncarcă” pentru actualizare.",
        ],
      },
      {
        title: "Copia de siguranță și datele tale",
        steps: [
          "În Gospodărie poți descărca oricând o copie de siguranță a datelor tale și o poți încărca pe alt dispozitiv.",
          "În modul demonstrativ datele nu pleacă din telefon; cu cont activ, datele gospodăriei sunt sincronizate în siguranță (detalii în pagina de confidențialitate).",
        ],
      },
    ],
    links: [
      { label: "Du-mă acolo: Gospodărie", href: "/gospodarie" },
      { label: "Du-mă acolo: Confidențialitate", href: "/confidentialitate" },
    ],
  },
];


const GUIDE_EN: Record<string, string> = {
  "1. Primii pași": "1. Getting started",
  "Pornești imediat în modul demonstrativ sau îți creezi cont pentru a împărți listele cu familia.": "Start right away in demo mode, or create an account to share lists with your household.",
  "Contul și gospodăria": "Account and household",
  "Deschide aplicația și alege modul demonstrativ dacă vrei doar să o încerci pe telefonul tău.": "Open the app and choose demo mode if you just want to try it on your phone.",
  "Pentru sincronizare pe mai multe telefoane, creează un cont cu email și parolă, apoi dă un nume gospodăriei.": "To sync across multiple phones, create an account with an email and password, then name your household.",
  "Invitarea membrilor și rolurile": "Inviting members and roles",
  "Intră în Gospodărie la secțiunea Membri și generează un link de invitație.": "Go to Household, open Members, and generate an invitation link.",
  "Trimite linkul persoanei din familie; proprietarul și administratorii pot gestiona membrii, iar membrii editează listele, rețetele și cămara.": "Send the link to a household member. Owners and administrators can manage members; members can edit lists, recipes and the pantry.",
  "Instalarea pe telefon și folosirea fără internet": "Install on your phone and use offline",
  "Pe Android (Chrome), deschide meniul browserului și alege „Adaugă pe ecranul principal” sau „Instalează aplicația”.": "On Android (Chrome), open the browser menu and choose “Add to Home screen” or “Install app”.",
  "Pe iPhone (Safari), apasă butonul de partajare și alege „Adaugă la ecranul principal”.": "On iPhone (Safari), tap the Share button and choose “Add to Home Screen”.",
  "Odată deschisă, aplicația păstrează datele pe telefon și funcționează și fără internet.": "Once opened, the app keeps data on your phone and also works without an internet connection.",
  "Du-mă acolo: Gospodărie": "Go to: Household",
  "Du-mă acolo: Autentificare": "Go to: Sign in",
  "2. Cumpărături": "2. Shopping",
  "Faci lista rapid, o împarți pe raioane și bifezi produsele direct la raft.": "Create your list quickly, group items by aisle, and check them off as you shop.",
  "Adăugarea pe listă": "Adding items to a list",
  "Scrie produsul cu tot cu cantitate în câmpul de sus (de exemplu „2 kg roșii”) și apasă Adaugă.": "Enter the item and quantity in the field at the top (for example, “2 kg tomatoes”), then tap Add.",
  "Poți organiza produsele pe raioane și magazine ca să le găsești mai ușor la cumpărături.": "Organize items by aisle and store to find them more easily while shopping.",
  "Bifarea în magazin și prețul": "Checking items off and recording prices",
  "Când pui produsul în coș, bifează-l: elementul coboară jos, în zona strânsă.": "When you put an item in your basket, check it off. It moves down into the collapsed section.",
  "Poți nota prețul plătit sau prețul de la raft și poți alege varianta exactă (gramaj și marcă).": "You can record the price paid or the shelf price, and select the exact product variant (size and brand).",
  "Finalizarea, lista recurentă și anularea": "Finishing a shop, recurring lists and undo",
  "Apasă „Am plătit” când ai terminat cumpărăturile pentru a salva cheltuiala în istoric.": "Tap “I've paid” when you finish shopping to save the expense to your history.",
  "Listele marcate ca recurente rămân pregătite pentru data viitoare.": "Lists marked as recurring stay ready for next time.",
  "Dacă vrei să amâni un produs folosește „Pune deoparte”, iar dacă ai șters ceva din greșeală apasă „Anulează”.": "To postpone an item, use “Set aside”. If you deleted something by mistake, tap “Undo”.",
  "Du-mă acolo: Cumpărături": "Go to: Shopping",
  "3. Bonul": "3. Receipts",
  "Citești bonul din fotografie sau prin dictare și potrivești fiecare linie cu produsele tale.": "Read a receipt from a photo or by dictation, then match each line to your products.",
  "Fotografia bonului sau scrierea manuală": "Receipt photo or manual entry",
  "Deschide „Citește bonul” și încarcă o fotografie clară, ajustând colțurile dacă este nevoie.": "Open “Read receipt” and upload a clear photo. Adjust the corners if needed.",
  "Poți folosi și „Scrie sau dictează” dacă preferi să introduci produsele cu vocea sau din tastatură.": "You can also use “Type or dictate” to enter items by voice or keyboard.",
  "Verificarea și potrivirea liniilor": "Reviewing and matching receipt lines",
  "Verifică denumirea, cantitatea și prețul pe fiecare rând citit de pe bon.": "Check the name, quantity and price on every line read from the receipt.",
  "Apasă „Alege produsul” ca să legi rândul de un produs existent sau salvează-l „ca produs nou”.": "Tap “Choose product” to link the line to an existing product, or save it as a new product.",
  "Produsele confirmate bifează lista și intră în istoric și în prețurile pe magazine.": "Confirmed products are checked off the list and added to your history and store prices.",
  "Du-mă acolo: Citește bonul": "Go to: Read receipt",
  "4. Rețete și planul meselor": "4. Recipes and meal plan",
  "Păstrezi rețetele preferate, le pui în planul săptămânii și trimiți ingredientele în listă.": "Save your favourite recipes, add them to the weekly plan, and send their ingredients to your shopping list.",
  "Rețete, import și fotografii": "Recipes, imports and photos",
  "Adaugă o rețetă nouă sau import-o dintr-un link ori din text (cu traducere automată dacă este în altă limbă).": "Add a new recipe or import one from a link or text (with automatic translation if it is in another language).",
  "Poți atașa o fotografie a preparatului și vezi costul estimat pe porție din prețurile cunoscute.": "You can attach a photo of the dish and see its estimated cost per serving based on known prices.",
  "Planul săptămânii și „Am gătit”": "Weekly plan and “I've cooked”",
  "Programează rețetele pe zile în Plan și generează lista de cumpărături cu ingredientele care lipsesc.": "Schedule recipes by day in the Plan and generate a shopping list with the ingredients you are missing.",
  "După ce gătești, apasă „Am gătit” pentru a scădea automat ingredientele din cămară.": "After cooking, tap “I've cooked” to automatically deduct the ingredients from your pantry.",
  "Du-mă acolo: Rețete": "Go to: Recipes",
  "Du-mă acolo: Planul meselor": "Go to: Meal plan",
  "5. Buget și prețuri": "5. Budget and prices",
  "Urmărești cheltuielile gospodăriei și compari prețurile între magazine și piețe.": "Track household spending and compare prices across stores and markets.",
  "Bugetul și istoricul cumpărăturilor": "Budget and shopping history",
  "Stabilește un buget lunar sau săptămânal în secțiunea Buget.": "Set a monthly or weekly budget in the Budget section.",
  "Cheltuielile se adună din cumpărăturile finalizate și din tranzacțiile adăugate direct, fără dublă numărare.": "Expenses are collected from completed shopping trips and directly added transactions, without double-counting.",
  "Poți vedea oricând toate cumpărăturile anterioare în Istoric.": "You can view all previous shopping trips in History at any time.",
  "Prețuri pe magazine și comparare": "Prices by store and comparison",
  "Fiecare preț salvat la cumpărături sau de pe bon rămâne asociat magazinului sau pieței.": "Every price saved while shopping or from a receipt stays linked to its store or market.",
  "În secțiunea Prețuri poți compara cât costă același produs în locuri diferite.": "In the Prices section, you can compare the cost of the same product at different places.",
  "Du-mă acolo: Buget": "Go to: Budget",
  "Du-mă acolo: Prețuri": "Go to: Prices",
  "Du-mă acolo: Istoric": "Go to: History",
  "6. Cămara": "6. Pantry",
  "Știi ce ai prin casă, ce expiră curând și ce poți găti cu stocul actual.": "Know what you have at home, what is expiring soon, and what you can cook with your current stock.",
  "Stocul și termenele de expirare": "Stock and expiry dates",
  "Adaugă produsele în cămară, frigider sau congelator și notează termenul de expirare.": "Add items to the pantry, fridge or freezer and record their expiry dates.",
  "Produsele care se apropie de termen sunt evidențiate ca să le folosești la timp.": "Items nearing their expiry date are highlighted so you can use them in time.",
  "„Ce pot găti” și scăderea la gătit": "“What can I cook?” and deducting ingredients",
  "Folosește filtrul „Ce pot găti” ca să vezi rețetele pentru care ai deja ingredientele.": "Use the “What can I cook?” filter to see recipes for which you already have the ingredients.",
  "Când apeși „Am gătit” pe o rețetă, cantitățile folosite se scad automat din cămară.": "When you tap “I've cooked” on a recipe, the quantities used are automatically deducted from your pantry.",
  "Du-mă acolo: Cămara": "Go to: Pantry",
  "7. Întrebări frecvente": "7. Frequently asked questions",
  "Cum funcționează sincronizarea, actualizările, copia de siguranță și confidențialitatea.": "How syncing, updates, backups and privacy work.",
  "Sincronizarea între membri și actualizările": "Syncing between members and updates",
  "Dacă folosești un cont, modificările făcute offline se sincronizează automat când revine internetul.": "If you use an account, changes made offline sync automatically when your internet connection returns.",
  "Când apare o versiune nouă a aplicației, vezi jos mesajul „Versiune nouă” — apasă „Reîncarcă” pentru actualizare.": "When a new app version is available, you'll see a “New version” message at the bottom. Tap “Reload” to update.",
  "Copia de siguranță și datele tale": "Backups and your data",
  "În Gospodărie poți descărca oricând o copie de siguranță a datelor tale și o poți încărca pe alt dispozitiv.": "In Household, you can download a backup copy of your data at any time and upload it to another device.",
  "În modul demonstrativ datele nu pleacă din telefon; cu cont activ, datele gospodăriei sunt sincronizate în siguranță (detalii în pagina de confidențialitate).": "In demo mode, your data stays on your phone. With an active account, household data is securely synced (see the Privacy page for details).",
  "Du-mă acolo: Confidențialitate": "Go to: Privacy"
};

function localizeGuide<T>(value: T): T {
  if (typeof value === "string") return (GUIDE_EN[value] ?? value) as T;
  if (Array.isArray(value)) return value.map((item) => localizeGuide(item)) as T;
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, localizeGuide(item)])) as T;
  return value;
}
export default function GhidPage() {
  const { locale } = useLanguage();
  const sections = locale === "en" ? localizeGuide(GUIDE_SECTIONS) : GUIDE_SECTIONS;
  const labels = locale === "en"
    ? { back: "Back to Household", home: "Home", guide: "User guide", title: "How to use Pantry", description: "Short steps for every part of the app. The guide also works offline.", nav: "Guide sections" }
    : { back: "Înapoi la Gospodărie", home: "Acasă", guide: "Ghid de folosire", title: "Cum folosești Cămara", description: "Pași scurți pentru fiecare parte a aplicației. Ghidul funcționează și fără internet.", nav: "Secțiuni ghid" };
  return (
    <StandalonePage wide>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/gospodarie"
          className="inline-flex min-h-12 items-center gap-1.5 rounded-full px-2 text-sm font-medium text-ink-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          <ArrowLeft size={16} /> {labels.back}
        </Link>
        <Link
          href="/"
          className="inline-flex min-h-12 items-center gap-1.5 rounded-full px-2 text-sm font-medium text-ink-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          {labels.home}
        </Link>
      </div>

      <header className="mb-6">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold uppercase tracking-wider text-brand">
          <FileText size={14} /> {labels.guide}
        </div>
        <PageTitle>{labels.title}</PageTitle>
        <p className="mt-2 text-sm text-ink-2">
          {labels.description}
        </p>
      </header>

      <nav aria-label={labels.nav} className="mb-6 flex flex-wrap gap-2">
        {sections.map((section) => (
          <a
            key={section.id}
            href={`#${section.id}`}
            className="inline-flex min-h-10 items-center rounded-full border border-line bg-surface px-3.5 py-1.5 text-sm font-medium text-ink transition hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            {section.title}
          </a>
        ))}
      </nav>

      <div className="flex flex-col gap-5">
        {sections.map((section) => (
          <Card key={section.id} id={section.id} className="scroll-mt-4 flex flex-col gap-4 p-5">
            <div>
              <h2 className="text-section-title font-semibold tracking-tight text-on-surface">
                {section.title}
              </h2>
              <p className="mt-1 text-sm text-ink-2">{section.summary}</p>
            </div>

            <div className="flex flex-col gap-4">
              {section.actions.map((action) => (
                <div key={action.title} className="rounded-2xl bg-surface-2/70 p-3.5">
                  <h3 className="text-[15px] font-semibold text-ink">{action.title}</h3>
                  <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-ink-2">
                    {action.steps.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              {section.links.map((link) => {
                const cls = "inline-flex min-h-11 items-center gap-1.5 rounded-full bg-brand-soft px-4 py-2 text-sm font-medium text-brand transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";
                return link.href.includes("demo=0") ? (
                  <a key={`${section.id}-${link.href}`} href={link.href} className={cls}>
                    {link.label}
                    <ArrowRight size={15} />
                  </a>
                ) : (
                  <Link key={`${section.id}-${link.href}`} href={link.href} className={cls}>
                    {link.label}
                    <ArrowRight size={15} />
                  </Link>
                );
              })}
            </div>
          </Card>
        ))}
      </div>
    </StandalonePage>
  );
}
