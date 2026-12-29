"use client";

import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "@/components/ui/icons";
import { Card, PageTitle } from "@/components/ui/misc";
import { StandalonePage } from "@/components/ui/standalone-page";
import { useLanguage } from "@/components/app/language-provider";

export default function ConfidentialitatePage() {
  const { locale } = useLanguage();
  if (locale === "en") {
    return (
      <StandalonePage wide>
        <div className="mb-6">
          <Link
            href="/"
            className="inline-flex min-h-12 items-center gap-1.5 rounded-full px-2 text-sm font-medium text-ink-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            <ArrowLeft size={16} /> Back to app
          </Link>
        </div>

        <header className="mb-8">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold uppercase tracking-wider text-brand">
            <ShieldCheck size={14} /> Privacy
          </div>
          <PageTitle>Privacy Policy</PageTitle>
          <p className="mt-2 text-sm text-ink-2">
            Last updated: November 1, 2026 · Working draft for launch
          </p>
        </header>

        <Card className="flex flex-col gap-6 p-6 leading-relaxed">
          <section>
            <h2 className="text-section-title font-semibold tracking-tight text-on-surface">1. Who We Are (Data Controller)</h2>
            <p className="mt-2 text-[15px] text-ink-2">
              The <strong>Cămara</strong> app is a service dedicated to organizing shopping, recipes, pantry food items, and household budgets.
            </p>
            <div className="mt-3 rounded-2xl bg-surface-2 p-3 text-sm text-ink-2">
              <p className="font-medium text-ink">Controller details [TO BE COMPLETED]:</p>
              <p>Name: [TO BE COMPLETED: Operator Name / Individual / Legal Entity]</p>
              <p>Address / Registered office: [TO BE COMPLETED: Full address, Romania]</p>
              <p>Data protection contact email: [TO BE COMPLETED: contact@appcamara.ro]</p>
            </div>
          </section>

          <section>
            <h2 className="text-section-title font-semibold tracking-tight text-on-surface">2. Local-First Principle and Data Collected</h2>
            <p className="mt-2 text-[15px] text-ink-2">
              Cămara is designed on a <em>local-first</em> architecture. This means your data is stored and processed primarily directly on your device in a local database (IndexedDB).
            </p>
            <ul className="mt-2 list-disc pl-5 text-[15px] text-ink-2 space-y-1">
              <li>
                <strong>Demo mode (no account):</strong> All lists, recipes, pantry items, and expenses remain exclusively on your device. No personal data is sent to servers.
              </li>
              <li>
                <strong>Account mode (Cloud sync):</strong> We only collect your email address and an encrypted password via Supabase Auth, plus the display name you choose for your household. Household data is synced so it can be accessed across devices by household members.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-section-title font-semibold tracking-tight text-on-surface">3. Where Data Lives and How It Is Protected</h2>
            <p className="mt-2 text-[15px] text-ink-2">
              For signed-in users, synced data is hosted via secure Supabase infrastructure in the European Union (Frankfurt, Germany region — <code>eu-central-1</code>).
            </p>
            <p className="mt-2 text-[15px] text-ink-2">
              All tables are protected by strict Row Level Security (RLS) policies. A user can only read or modify data belonging to households they are officially part of. Recipe photos are stored in a private bucket accessible only to household members.
            </p>
          </section>

          <section>
            <h2 className="text-section-title font-semibold tracking-tight text-on-surface">4. External Services and Assisted Processing</h2>
            <ul className="mt-2 list-disc pl-5 text-[15px] text-ink-2 space-y-2">
              <li>
                <strong>Receipt scanning (OCR):</strong> Receipt text recognition runs locally on your phone (Tesseract.js) or optionally via AI assistant (Gemini). The cropped receipt image is sent solely to extract product lines and is not stored on the server.
              </li>
              <li>
                <strong>Web recipe import:</strong> When you provide a recipe web address (URL), the server fetches only the public content of that page to extract ingredients and preparation steps.
              </li>
              <li>
                <strong>Recipe import from photos:</strong> When you select photos of a recipe, the resized images are sent via AI assistant (Gemini) solely to extract the title, ingredients, and steps, and are not stored on the server.
              </li>
              <li>
                <strong>Recipe translation:</strong> Recipe text may be translated using dedicated external services (Gemini / MyMemory). Only ingredient names and cooking instructions are sent, without personally identifiable data.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-section-title font-semibold tracking-tight text-on-surface">5. Your Rights under GDPR (Art. 15–22)</h2>
            <p className="mt-2 text-[15px] text-ink-2">
              Under the General Data Protection Regulation (GDPR), you have full rights over your data:
            </p>
            <ul className="mt-2 list-disc pl-5 text-[15px] text-ink-2 space-y-2">
              <li>
                <strong>Right of access and portability (Art. 15, 20):</strong> You can download a complete copy of your household data in JSON format at any time from <em>Household → Download a copy</em>.
              </li>
              <li>
                <strong>Right to erasure / “Right to be forgotten” (Art. 17):</strong> You can permanently delete your account at any time directly in the app from <em>Household → Your account → Delete account</em>. If you are the sole member of the household, the entire household and associated photos are permanently and irreversibly deleted from the database and storage.
              </li>
              <li>
                <strong>Right to rectification (Art. 16):</strong> You can update your profile name and account details at any time.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-section-title font-semibold tracking-tight text-on-surface">6. Contact</h2>
            <p className="mt-2 text-[15px] text-ink-2">
              For any questions or requests regarding the privacy of your data, you can contact us at: <strong>[TO BE COMPLETED: contact@appcamara.ro]</strong>.
            </p>
          </section>
        </Card>

        <footer className="mt-8 flex flex-wrap items-center justify-center gap-x-4 text-xs text-ink-2">
          <Link href="/termeni" className="inline-flex min-h-12 items-center rounded-full px-2 hover:underline focus-visible:outline-2 focus-visible:outline-brand">
            Terms and Conditions
          </Link>
          <span>·</span>
          <Link href="/" className="inline-flex min-h-12 items-center rounded-full px-2 hover:underline focus-visible:outline-2 focus-visible:outline-brand">
            Cămara App
          </Link>
        </footer>
      </StandalonePage>
    );
  }
  return (
    <StandalonePage wide>
      <div className="mb-6">
        <Link
          href="/"
          className="inline-flex min-h-12 items-center gap-1.5 rounded-full px-2 text-sm font-medium text-ink-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          <ArrowLeft size={16} /> Înapoi la aplicație
        </Link>
      </div>

      <header className="mb-8">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold uppercase tracking-wider text-brand">
          <ShieldCheck size={14} /> Confidențialitate
        </div>
        <PageTitle>
          Politica de Confidențialitate
        </PageTitle>
        <p className="mt-2 text-sm text-ink-2">
          Ultima actualizare: 1 noiembrie 2026 · Ciornă de lucru pentru lansare
        </p>
      </header>

      <Card className="flex flex-col gap-6 p-6 leading-relaxed">
        <section>
          <h2 className="text-section-title font-semibold tracking-tight text-on-surface">1. Cine suntem (Operatorul de date)</h2>
          <p className="mt-2 text-[15px] text-ink-2">
            Aplicația <strong>Cămara</strong> este un serviciu dedicat organizării cumpărăturilor, rețetelor, alimentelor din cămară și bugetului gospodăriei.
          </p>
          <div className="mt-3 rounded-2xl bg-surface-2 p-3 text-sm text-ink-2">
            <p className="font-medium text-ink">Datele operatorului [DE COMPLETAT]:</p>
            <p>Denumire: [DE COMPLETAT: Nume operator / Persoană Fizică / Societate Comercială]</p>
            <p>Adresă / Sediu: [DE COMPLETAT: Adresă completă, România]</p>
            <p>Email contact pentru protecția datelor: [DE COMPLETAT: contact@appcamara.ro]</p>
          </div>
        </section>

        <section>
          <h2 className="text-section-title font-semibold tracking-tight text-on-surface">2. Principiul Local-First și Datele colectate</h2>
          <p className="mt-2 text-[15px] text-ink-2">
            Cămara este proiectată pe o arhitectură <em>local-first</em>. Asta înseamnă că datele tale sunt stocate și procesate în primul rând direct pe dispozitivul tău, într-o bază de date locală (IndexedDB).
          </p>
          <ul className="mt-2 list-disc pl-5 text-[15px] text-ink-2 space-y-1">
            <li>
              <strong>Modul demonstrativ (fără cont):</strong> Toate listele, rețetele, produsele din cămară și cheltuielile rămân exclusiv pe dispozitivul tău. Nicio dată cu caracter personal nu este transmisă către servere.
            </li>
            <li>
              <strong>Modul cu cont (Sincronizare cloud):</strong> Colectăm doar adresa de email și o parolă criptată prin Supabase Auth, plus numele afișat pe care îl alegi pentru gospodărie. Datele gospodăriei sunt sincronizate pentru a fi accesibile de pe mai multe dispozitive ale membrilor gospodăriei.
            </li>
          </ul>
        </section>

        <section>
          <h2 className="text-section-title font-semibold tracking-tight text-on-surface">3. Unde stau datele și cum sunt protejate</h2>
          <p className="mt-2 text-[15px] text-ink-2">
            Pentru utilizatorii autentificați, datele sincronizate sunt găzduite prin infrastructura securizată Supabase în Uniunea Europeană (regiunea Frankfurt, Germania — <code>eu-central-1</code>).
          </p>
          <p className="mt-2 text-[15px] text-ink-2">
            Toate tabelele sunt protejate prin politici stricte de securitate la nivel de rând (Row Level Security - RLS). Un utilizator poate citi sau modifica exclusiv datele aparținând gospodăriilor din care face parte oficial. Fotografiile rețetelor sunt stocate într-un depozit privat și sunt accesibile doar membrilor gospodăriei.
          </p>
        </section>

        <section>
          <h2 className="text-section-title font-semibold tracking-tight text-on-surface">4. Servicii externe și prelucrări asistate</h2>
          <ul className="mt-2 list-disc pl-5 text-[15px] text-ink-2 space-y-2">
            <li>
              <strong>Citirea bonurilor (OCR):</strong> Recunoașterea textului de pe bon se realizează local pe telefon (Tesseract.js) sau opțional prin asistent AI (Gemini). Imaginea decupată a bonului este trimisă exclusiv pentru extragerea liniilor de produse și nu este stocată pe server.
            </li>
            <li>
              <strong>Importul rețetelor de pe internet:</strong> Când furnizezi o adresă web (URL) pentru o rețetă, serverul descarcă doar conținutul public al acelei pagini pentru a extrage ingredientele și pașii de preparare.
            </li>
            <li>
              <strong>Importul rețetelor din fotografii:</strong> Când alegi poze ale unei rețete, imaginile redimensionate sunt trimise prin asistent AI (Gemini) exclusiv pentru extragerea titlului, ingredientelor și pașilor și nu sunt stocate pe server.
            </li>
            <li>
              <strong>Traducerea rețetelor:</strong> Textele rețetelor pot fi traduse prin servicii externe dedicate (Gemini / MyMemory). Sunt trimise strict denumirile ingredientelor și instrucțiunile culinare, fără date de identificare personală.
            </li>
          </ul>
        </section>

        <section>
          <h2 className="text-section-title font-semibold tracking-tight text-on-surface">5. Drepturile tale conform GDPR (Art. 15–22)</h2>
          <p className="mt-2 text-[15px] text-ink-2">
            Conform Regulamentului General privind Protecția Datelor (GDPR), beneficiezi de drepturi depline asupra datelor tale:
          </p>
          <ul className="mt-2 list-disc pl-5 text-[15px] text-ink-2 space-y-2">
            <li>
              <strong>Dreptul de acces și portabilitate (Art. 15, 20):</strong> Poți descărca oricând o copie completă a datelor gospodăriei în format JSON din ecranul <em>Gospodărie → Descarcă o copie</em>.
            </li>
            <li>
              <strong>Dreptul la ștergerea datelor / „Dreptul de a fi uitat” (Art. 17):</strong> Îți poți șterge definitiv contul oricând direct din aplicație din ecranul <em>Gospodărie → Contul tău → Șterge contul</em>. Dacă ești unicul membru al gospodăriei, întreaga gospodărie și fotografiile asociate se șterg definitiv și ireversibil din baza de date și din spațiul de stocare.
            </li>
            <li>
              <strong>Dreptul la rectificare (Art. 16):</strong> Poți actualiza oricând numele de profil și detaliile din cont.
            </li>
          </ul>
        </section>

        <section>
          <h2 className="text-section-title font-semibold tracking-tight text-on-surface">6. Contact</h2>
          <p className="mt-2 text-[15px] text-ink-2">
            Pentru orice întrebări sau solicitări legate de confidențialitatea datelor tale, ne poți contacta la adresa de email: <strong>[DE COMPLETAT: contact@appcamara.ro]</strong>.
          </p>
        </section>
      </Card>

      <footer className="mt-8 flex flex-wrap items-center justify-center gap-x-4 text-xs text-ink-2">
        <Link href="/termeni" className="inline-flex min-h-12 items-center rounded-full px-2 hover:underline focus-visible:outline-2 focus-visible:outline-brand">
          Termeni și condiții de utilizare
        </Link>
        <span>·</span>
        <Link href="/" className="inline-flex min-h-12 items-center rounded-full px-2 hover:underline focus-visible:outline-2 focus-visible:outline-brand">
          Aplicația Cămara
        </Link>
      </footer>
    </StandalonePage>
  );
}

