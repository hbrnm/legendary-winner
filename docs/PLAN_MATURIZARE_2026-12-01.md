# Plan de Maturizare — Cămara (consolidat cu `idee chatgpt/`)

**Data:** 2026-12-01  
**Surse analizate:** `idee chatgpt/idee1.md.odt` (Specificație FamilyOS v2.0), `idee chatgpt/LibreOffice Writer.odt` (Arhitectură, model de date, AI Governance, criterii de acceptanță) și starea actuală a codului (`Cămara`).

---

## 1. Unde suntem acum (Ce avem deja în Cămara)

Cămara acoperă deja nucleul tehnic și funcțional descris în `idee chatgpt/` (cu **930 teste unitare/servicii** și **108 teste E2E**):
- **Arhitectură & Offline-first:** Next.js 16 static export + PWA (`sw.js`, `manifest.webmanifest`, fonturi `.woff2` offline), Dexie (IndexedDB) cu `outbox` și sincronizare Supabase + RLS pe `household_id`.
- **Gospodării & GDPR:** conturi, invitații prin link (`/invitatie/`), roluri (`owner`, `admin`, `member`), export date și ștergere cont.
- **Cumpărături & Bonuri:** liste comune, adăugare rapidă, grupare pe raioane/magazine, prețuri și variante comerciale, OCR local + AI (`read-receipt`), istoric.
- **Rețete & Plan:** catalog + rețete proprii, import link/text/foto + traducere AI (`translate-recipe`), „Am gătit” cu scădere din cămară, plan săptămânal cu generare listă.
- **Cămară & Buget & Calorii:** stoc pe locații și expirări, bugete lunare/categorii/magazine, cheltuieli manuale și recurente, venituri, jurnal caloric adult + scaner coduri de bare.

---

## 2. Gap-uri identificate față de `idee chatgpt/`

1. **Familie, Copii & Alergeni:** lipsesc profilurile informative pentru copii (fără cont propriu și fără urmărire calorică) și verificarea/avertizarea strictă a alergenilor la nivel de familie (regula: *lipsa datelor nu înseamnă siguranță*).
2. **Inventar & Reconciliere bon:** lipsește istoricul de mișcări în cămară (`InventoryMovement`), confirmarea explicită la „Bon → Cămară” și compararea structurată „Bon vs. Listă” (produse suplimentare/lipsă/înlocuite).
3. **Finanțe avansate:** lipsesc obiectivele de economisire (`SavingsGoal`, separate de cheltuieli) și analiza economiilor reale vs. estimate.
4. **Cumpărături inteligente:** lipsesc promoțiile structurate (2+1, reduceri cu card de fidelitate), cardurile de fidelitate și optimizarea coșului pe mai multe magazine.
5. **AI Governance & Confidențialitate adult:** propunerile AI au nevoie de format unitar (rezumat, date folosite, încredere, confirmare); jurnalul caloric adult trebuie să rămână strict privat la nivel de utilizator.
6. **Generator meniu AI, Foto mese & Push:** lipsesc generarea automată a meniului pe 7 zile (cu confirmare), recunoașterea foto a meselor și notificările push (VAPID).

---

## 3. Plan de execuție pe 3 Valuri (Maturizare incrementală)

### Valul 1 — Siguranță alimentară, Profiluri familie & Control stoc *(Prioritate maximă)*
- **Etapa 1.1 — Profiluri familie, Copii & Alergeni:**
  - Profiluri informative pentru copii (nume, vârstă, preferințe, alergii/restricții, fără cont și fără jurnal caloric).
  - Avertizări de alergeni în Rețete, Listă și Cămară cu cele 3 stări (`Compatibil`, `Informații insuficiente – neverificat`, `Alergen identificat`).
- **Etapa 1.2 — Reconciliere Bon ↔ Listă ↔ Cămară:**
  - Comparare automată bon vs. listă (suplimentare, lipsă, înlocuite, diferențe de preț).
  - Confirmare explicită înainte de adăugarea din bon în cămară + istoric mișcări (`InventoryMovement`) + fără ștergere automată silențioasă a produselor expirate.

### Valul 2 — Finanțe mature & Optimizare cumpărături
- **Etapa 2.1 — Obiective de economisire (`SavingsGoal`):**
  - Obiective cu sumă țintă, contribuții și progres în `/buget/` (separate strict de cheltuieli și transferuri).
- **Etapa 2.2 — Promoții, Carduri de fidelitate & Economii reale:**
  - Suport pentru reduceri procentuale / 2+1 / card fidelitate fără parole stocate.
  - Calcul economii estimate (pre-cumpărături) vs. economii reale (post-bon).
  - Recomandare inteligentă pe magazine preferate (cu prag de economie semnificativă).

### Valul 3 — AI Governance, Meniu automat & Notificări
- **Etapa 3.1 — AI Governance & Generator meniu 7 zile:**
  - Contract unitar pentru propunerile AI (rezumat, surse, nivel de încredere, posibile erori, confirmare obligatorie, respectare strictă a alergiilor).
  - Generare meniu săptămânal din buget + cămară + expirări + preferințe.
- **Etapa 3.2 — Notificări Push (VAPID) & Foto mese:**
  - Alerte push pentru produse care expiră curând și depășiri de buget.
  - Estimare nutrițională din fotografia mesei cu afișarea explicită a incertitudinii.
- **Etapa 3.3 — Pregătire Beta & Lansare publică:**
  - Completare date operator GDPR, verificare `test:db` / `test:e2e:cloud`, beta cu 10–20 de familii, opțional ambalare nativă (Capacitor) pentru Google Play / App Store.
