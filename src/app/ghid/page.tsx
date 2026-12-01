"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, FileText } from "@/components/ui/icons";
import { Card, PageTitle } from "@/components/ui/misc";
import { StandalonePage } from "@/components/ui/standalone-page";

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
          "În Gospodărie poți descărca oricând o copie JSON a datelor tale și o poți încărca pe alt dispozitiv.",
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

export default function GhidPage() {
  return (
    <StandalonePage wide>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/gospodarie"
          className="inline-flex min-h-12 items-center gap-1.5 rounded-full px-2 text-sm font-medium text-ink-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          <ArrowLeft size={16} /> Înapoi la Gospodărie
        </Link>
        <Link
          href="/"
          className="inline-flex min-h-12 items-center gap-1.5 rounded-full px-2 text-sm font-medium text-ink-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          Acasă
        </Link>
      </div>

      <header className="mb-6">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold uppercase tracking-wider text-brand">
          <FileText size={14} /> Ghid de folosire
        </div>
        <PageTitle>Cum folosești Cămara</PageTitle>
        <p className="mt-2 text-sm text-ink-2">
          Pași scurți pentru fiecare parte a aplicației. Ghidul funcționează și fără internet.
        </p>
      </header>

      <nav aria-label="Secțiuni ghid" className="mb-6 flex flex-wrap gap-2">
        {GUIDE_SECTIONS.map((section) => (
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
        {GUIDE_SECTIONS.map((section) => (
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
