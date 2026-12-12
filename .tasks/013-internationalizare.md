# 013 — Internationalizare (română + engleză)

## Obiectiv
Adăugarea limbii engleze în întreaga aplicație Cămara, păstrând româna ca limbă implicită și fără a modifica datele sau modul Local/Cloud.

## Decizii de arhitectură
- Locale inițiale: `ro` și `en`.
- Româna rămâne implicită pentru instalările existente; limba selectată se persistă local pe dispozitiv.
- Textele UI sunt externalizate în cataloage tipizate, fără traduceri inline în componente.
- Selectorul de limbă devine vizibil numai după ce acoperirea engleză este suficientă pentru fluxul complet; nu afișăm o opțiune EN parțial tradusă.
- `document.documentElement.lang`, metadata, formatarea datei/numărului și mesajele de accesibilitate trebuie să urmeze limba activă.
- Moneda, unitățile și datele financiare rămân dependente de setările/regiunea utilizatorului, nu sunt convertite automat la schimbarea limbii.
- Nu se traduc automat numele introduse de utilizator, gospodării, produse sau rețete personale.
- Datele persistate și schema IndexedDB/Supabase rămân neschimbate.
- Local rămâne complet separat de Cloud; alegerea limbii nu activează autentificarea, sincronizarea sau AI.

## Inventar inițial
- Next.js App Router, un singur root layout cu `<html lang="ro">`.
- Nu există în dependențele package.json o bibliotecă i18n dedicată.
- Texte românești sunt definite direct în pagini și componente.
- Navigarea, onboarding-ul și indicatorul de sincronizare sunt în `src/components/app/shell.tsx`.
- Metadatele aplicației sunt în `src/app/layout.tsx`.
- Pagini principale identificate: Acasă, autentificare, gospodărie/setări, cămară, cumpărături (listă/bon/istoric), rețete (listă/editare/import/detaliu), planificare, buget (principal/tranzacții/prețuri/diverse), sănătate, ghid, invitație, confidențialitate și termeni.

## Etape de implementare
1. Infrastructură i18n: locale, cataloage, provider/hook, persistență și formatare.
2. Traducerea cadrului comun: onboarding, navigare, shell, setări, autentificare, mesaje globale.
3. Traducerea paginilor și componentelor pe domenii: cămară/cumpărături, rețete/planificare, buget, sănătate și pagini informative.
4. Traducerea conținutului implicit livrat de aplicație (categorii, ingrediente, rețete demonstrative) fără a atinge conținutul utilizatorilor.
5. Teste de acoperire pentru chei, ambele locale, persistență, Local/Cloud și PWA; audit vizual și accesibilitate.

## Criterii de acceptare
- Nicio pagină sau stare de eroare accesibilă utilizatorului nu rămâne accidental în română când EN este selectată.
- Nicio cheie lipsă nu ajunge să fie afișată ca identificator tehnic.
- Schimbarea limbii nu reîncarcă/șterge baza de date și nu modifică modul aplicației.
- Preferința de limbă supraviețuiește reîncărcării și funcționează offline.
- Build, lint, typecheck, unit, DB și E2E trec.
