# Plan pentru produsul finit — Cămara

> Document de sinteză bazat pe starea actuală a codului (`package.json`, `src/app/`, `docs/VERIFICARE_2026-10-28.md`, `docs/ROADMAP.md`, `.tasks/018-lansare.md`, `.tasks/019-ghid.md`) și pe designul mobil generat în Sleek (`design/sleek/`).

---

## 1. Designul mobil în Sleek (referință vizuală)

Proiect Sleek: **Cămara** (`https://sleek.design/project/bQE6OzcF1l9`)  
Capturi salvate local în `design/sleek/`:
- `design/sleek/all-screens-combined.png` — vedere de ansamblu (4 ecrane)
- `design/sleek/acasa-user.png` — **Acasă** (planul zilei, progresul săptămânii, lista de azi, expirări, buget)
- `design/sleek/cumparaturi-user.png` — **Cumpărături** (adăugare rapidă, scanare bon, filtrare Supermarket/Piață, comparare prețuri)
- `design/sleek/retete-user.png` — **Rețete** (selector de porții, cost estimat, ingrediente lipsă, „Am gătit”)
- `design/sleek/buget-user.png` — **Buget** (buget lunar rămas, defalcare pe categorii fără dublă numărare, ultimele cumpărături)

### Direcția vizuală aplicată
- **Paletă**: aliniată cu `src/app/globals.css` — fundal nisip cald (`#F7F3EE`), carduri albe cu contur fin (`#DED4C8`), teracotă (`#9A4B26`) pentru acțiuni primare și tab activ, verde salvie (`#3E6B4C`) pentru prospețime și buget rămas, cerneală espresso (`#2C221E`) pentru contrast ridicat.
- **Navigație**: bară inferioară cu 5 tab-uri (`Acasă`, `Cumpărături`, `Rețete`, `Cămara`, `Buget`).
- **Observații din revizia capturilor** (de corectat la iterarea Sleek sau la implementare):
  1. Spațiere între cantitate/unitate și denumire (`2 kg cartofi`, `6 ouă`, `4 porții` în loc de `2 kgcartofi`, `6ouă`, `4porții`).
  2. Lipsește încă al 5-lea ecran din set: **Cămara** (inventar pe locații — cămară, frigider, congelator — cu termene de expirare și filtrul „Ce pot găti”).

---

## 2. Unde suntem acum (baza tehnică existentă)

- **Stack**: Next.js `16.4.6` (export static + PWA cu `sw.js`), React `19.3.0`, Tailwind CSS `4`, Dexie `4.4.6` (offline-first pe dispozitiv), Supabase JS `2.117.3`, OCR local cu `tesseract.js` + `@tesseract.js-data/ron`, scaner coduri `@zxing/browser`.
- **Fluxul principal implementat**: `plan → rețete → listă → cumpărături reale → buget → analiză`, cu mod demonstrativ offline și sincronizare pe gospodărie (roluri: proprietar, administrator, membru).
- **Verificare locală consemnată (`docs/VERIFICARE_2026-10-28.md`)**: 627/627 teste unitare/servicii, 52/52 teste E2E (Chromium, profil mobil), `lint`, `typecheck` și `build` curate (64 resurse în precache).
- **Conformitate GDPR de bază (`.tasks/018-lansare.md`)**: paginile `/confidentialitate/` și `/termeni/` (etapa 1) și ștergerea contului + descărcarea datelor (`delete_my_account`, etapa 2) sunt marcate ca finalizate în 1 nov. 2026, cu câmpurile de operator de completat de proprietar.

---

## 3. Planul pe etape până la produsul finit

### Faza A — Aliniere UI/UX și completare design (1–2 săptămâni)
1. **Generarea ecranului #5 (`Cămara`) în Sleek** și corectarea micro-spațierilor din cele 4 ecrane generate.
2. **Audit vizual pe telefon real (360 px – 390 px)** pentru alinierea componentelor din `src/app/` și `src/components/` cu ecranele din `design/sleek/` (ierarhie tipografică, carduri pe `Acasă`, comparare prețuri în `Cumpărături`, vizualul de buget).
3. **Verificare offline & PWA pe iOS Safari și Android Chrome**: instalare din browser, actualizare service worker (mesajul de versiune nouă), orientare EXIF la fotografierea bonului.

### Faza B — Închiderea restanțelor pre-lansare (1–2 săptămâni)
1. **Completarea datelor legale în `/confidentialitate/` și `/termeni/`**: datele operatorului, adresa pentru cereri GDPR și perioada de retenție după ștergerea contului (`.tasks/018-lansare.md`).
2. **Verificarea cloud pe Linux / CI**:
   - Rularea completă `npm run test:db` (Postgres + RLS) și `npm run test:e2e:cloud`.
   - Testarea end-to-end a sincronizării între 2 telefoane reale (iOS + Android) pe producție (`appcamara.vercel.app`) și a funcțiilor Edge (`read-receipt`, `translate-recipe`, `import-recipe`).
3. **Ghidul din aplicație `/ghid/` (`.tasks/019-ghid.md`)**:
   - Scrierea și aprobarea textelor scurte (2–5 pași) pentru cele 7 secțiuni, cu capturi reale și linkuri „Du-mă acolo”, inclus în `sw.js` pentru funcționare offline.
4. **Limitele și monitorizarea costurilor (`.tasks/018-lansare.md` etapa 3)**:
   - Verificarea cotelor Supabase (plan gratuit, backup manual documentat) și Gemini API (`read-receipt`, `translate-recipe`), plus decizia privind SMTP propriu pentru emailurile de confirmare/invitație.

### Faza C — Cerc restrâns / Beta (2–3 săptămâni)
1. **Invitarea a 10–20 de utilizatori** (familie și prieteni) pe gospodării reale.
2. **Colectarea erorilor reale și a metricilor**:
   - Rata de succes la OCR bonuri (local vs AI) și potrivirea produselor din catalog.
   - Conflicte de sincronizare offline/online între membrii aceleiași gospodării.
   - Consumul real de apeluri API (Supabase + Gemini).
3. **Stabilizare**: remedierea bug-urilor raportate în beta înainte de deschiderea publică.

### Faza D — Produs finit & creștere post-lansare (v1.0+)
1. **Lansare publică PWA** (eventual domeniu propriu + SMTP dedicat, la decizia proprietarului).
2. **Funcționalități cu valoare mare din `docs/ROADMAP.md`**:
   - **Notificări push de pe server** (chei VAPID) pentru alimente care expiră curând, chiar cu aplicația închisă.
   - **Scanare cod de bare + Open Food Facts** integrate peste variantele comerciale existente (`@zxing/browser` este deja în `package.json`).
   - **Valori nutriționale** completate dintr-o sursă verificată pentru rețete și catalog.
   - **Realtime în testele E2E cloud** și automatizarea backup-urilor de bază de date.
3. **Opțional — Aplicație nativă în magazine (App Store / Google Play)**:
   - Ambalare prin **Capacitor** (refolosind exportul static Next.js și Dexie) sau migrare graduală în **React Native (Expo)** dacă se dorește acces nativ extins (widget-uri, notificări locale/push native, cameră dedicată pentru bonuri și coduri de bare).
