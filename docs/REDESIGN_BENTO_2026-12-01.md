# Design Redesign Complet — Cămara (Bento Modular & Expresiv)

**Data:** 2026-12-01  
**Stare:** Validat prin `@brainstorming` (pre-implementare)

---

## 1. Rezumat de înțelegere (Understanding Summary)

- **Ce construim:** Redesign vizual și UI/UX complet al aplicației **Cămara** (ierarhie vizuală, componente, layout, stări de interacțiune și sistem de design unitar), păstrând intactă arhitectura actuală (Next.js 16 static export, Dexie offline-first, Supabase).
- **De ce există:** Pentru a unifica și moderniza experiența vizuală și de utilizare pe toate ecranele, într-o direcție complet nouă față de mockup-urile anterioare din `design/sleek/`.
- **Pentru cine este:** Gospodării din România care folosesc aplicația în principal de pe telefon (în magazin cu o singură mână sau în bucătărie), dar și pe desktop.
- **Aria de acoperire (Scope):** Toate ecranele principale (`Acasă`, `Cumpărături`, `Rețete`, `Plan`, `Cămara`, `Buget`) și secundare (`Autentificare`, `Gospodărie`, `Ghid`, `Admin`, paginile legale), în **mod luminos** și **mod întunecat**.
- **Constrângeri cheie:** Mobil întâi de la `360 px`, zone de atingere `≥ 44 px`, tokeni CSS centralizați în `src/app/globals.css`, ton cald în română („tu”).
- **Non-goals explicite:** Nu modificăm logica de business, schema bazei de date, RLS-ul, autentificarea, sync-ul Supabase/Dexie sau contractele API; nu adăugăm dependențe UI grele.

---

## 2. Presupuneri și Riscuri (Assumptions & Risks)

### Presupuneri (Cerințe non-funcționale)
- **Performanță:** Păstrăm exportul static (`out/`) și bugetul actual de performanță folosind doar Tailwind CSS v4, tokeni CSS și `lucide-react`.
- **Scală și disponibilitate:** Funcționare 100% offline-first (Dexie) și în modul demonstrativ, cu sincronizare pe gospodărie când există conexiune.
- **Securitate și confidențialitate:** Nicio modificare la fluxurile de date sau permisiuni; niciun secret expus în UI/loguri.
- **Mentenanță și calitate:** Rutele URL existente rămân neschimbate; `npm test`, `npm run typecheck`, `npm run lint`, `npm run build` și `npm run test:e2e` trebuie să treacă după implementare (cu actualizarea testelor E2E doar unde se schimbă structura DOM).

### Riscuri recunoscute
- Layout-ul Bento pe ecrane înguste (`360 px`) poate deveni aglomerat dacă se pun prea multe coloane sau texte lungi în tile-uri; mitigat prin limita de max. 2 coloane pentru metrici scurte și 1 coloană pentru liste.
- Schimbarea completă a paletei necesită revalidarea contrastului WCAG AA în ambele teme (`src/app/contrast.test.ts`).

---

## 3. Jurnalul de decizii (Decision Log)

| Decizie | Ce s-a decis | Alternative considerate | Motivul alegerii |
| --- | --- | --- | --- |
| **Scope redesign** | Redesign complet UI/UX, păstrând arhitectura Next.js 16 + Dexie + Supabase | Continuare parțială `design/sleek/`; refacere completă de produs/stack | Risc minim asupra logicii, datelor și sincronizării offline |
| **Direcție estetică** | **Bento Modular & Expresiv** (direcție nouă față de `sleek`) | Atelier Cald & Tactil; Swiss Crisp & Ultra-Rapid | Ierarhie vizuală bogată și clară pe module |
| **Paletă de culori** | **Prună & Teal** (`#6D3B8E` + `#1D7A74`, Light `#F7F6F9` / Dark `#141118`) | Teracotă + Salvie; Botanic & Miere; Cobalt & Coral | Aspect modern, editorial, distinctiv față de aplicațiile clasice |
| **Acoperire ecrane & teme** | Toate ecranele principale + secundare, Light + Dark, fără librării grele | Doar ecranele de bază; prototip pe 1–2 ecrane | Consistență completă și păstrarea performanței PWA offline |
| **Arhitectură UI** | Primitive Bento refolosibile peste tokenii din `src/app/globals.css` | Stilizare ad-hoc per pagină | Mentenanță ușoară și evitare de duplicare |

---

## 4. Designul Final

### 4.1. Sistemul vizual Bento & Tokenii CSS
- **Suprafețe & raze:** Carduri Bento cu rază generoasă (`--radius-bento: 22px`, `--radius-pill: 999px`), 3 niveluri de suprafață (`--bg`, `--surface` cu contur subtil `1px` din `--line`, `--surface-2` / containere semantice). Elevație minimă pe mobil (umbre doar pe bottom sheets / modale).
- **Paleta Prună & Teal (Light + Dark):**
  - *Mod luminos:* fundal `--bg: #F7F6F9`, carduri alb curat, primar **Prună** (`#6D3B8E`), secundar **Teal** (`#1D7A74`).
  - *Mod întunecat:* fundal `--bg: #141118`, carduri `#1E1A24`, accente lavandă luminoasă și mentă/teal adaptate pentru contrast WCAG AA.
  - *Semantice:* accente dedicate per modul/status (buget, prospețime, atenție/expirare, mese), toate testate prin `contrast.test.ts` și `tokens.test.ts`.
- **Tipografie & Ergonomie 360 px:**
  - Titluri expresive (`font-semibold tracking-tight`), cifre tabulare (`tabular-nums`) pentru prețuri, cantități și calorii.
  - Zone interactive `≥ 44×44 px`; grila Bento pe `360–430 px` folosește max. 2 coloane pentru metrici scurte și 1 coloană pentru liste/texte.

### 4.2. Arhitectura componentelor & Navigația
- **Primitive UI în `src/components/ui/`:**
  - `BentoGrid` — grilă responsivă (`1 col` pentru liste/texte pe mobil, `2 col` pentru tile-uri scurte pe `360–430 px`, `2–3 col` pe desktop).
  - `BentoCard` — container cu variante (`default`, `tint`, `hero`, `interactive`) și sloturi (`header`, `body`, `footer`).
  - `StatTile` — bloc compact pentru indicatori (`tabular-nums`, iconiță în pastilă semantică, etichetă scurtă).
  - `BottomSheet` — sertar mobil pentru acțiuni rapide cu o singură mână (adăugare produs, preț, „Am gătit”, filtre).
  - `CategoryBadge` / `StatusPill` — pastile unitare pentru raioane, categorii și termene.
- **Navigație & Shell:**
  - **Mobil:** header compact (titlu + stare sync/offline + acces rapid la `Gospodărie`/Setări) și bară inferioară tip *dock* (`≥ 44 px`) pentru fluxul principal (`Acasă`, `Cumpărături`, `Rețete`, `Plan`, `Cămara`), cu acces direct la `Buget` din `Acasă` și meniul secundar.
  - **Desktop:** rail lateral compact + grilă Bento extinsă.
  - **Ecrane secundare** (`Autentificare`, `Gospodărie`, `Ghid`, `Admin`, `Confidențialitate`, `Termeni`): folosesc aceleași `BentoCard`, input-uri și butoane unificate.

### 4.3. Ecranele cheie, Stări de eroare & Edge cases
- **`Acasă`:** Hero card *„Azi la masă”* + 2 `StatTile` alăturate (*De cumpărat* și *Buget rămas*) + card *Expiră curând* + acțiuni rapide (`+ Produs`, `+ Cheltuială`).
- **`Cumpărături`:** Adăugare rapidă accesibilă cu o singură mână, grupare pe raioane/magazine cu pastile colorate, rânduri `≥ 44 px` pentru bifat în magazin, bară de total/finalizare.
- **`Rețete` & `Plan`:** Carduri Bento cu timp, porții și status ingrediente (*„Poți găti acum”*), `BottomSheet` pentru *„Am gătit”*; în `Plan`, zilele săptămânii ca blocuri clare cu generare listă.
- **`Cămara` & `Buget`:** `Cămara` cu badge-uri de prospețime/expirare și locație; `Buget` cu rezumat Bento lunar + defalcare pe categorii.
- **Offline & Erori:** Indicator discret în header pentru modul offline/demo; mesaje de eroare calde în română, cu pas următor clar.
- **Edge cases:** Zero overflow orizontal la `360 px` (`min-w-0`, wrap controlat); *empty states* cu un singur CTA clar; contrast WCAG AA verificat în Light și Dark.

### 4.4. Strategia de testare
- `npm run typecheck` și `npm run lint` (0 erori după fiecare etapă).
- `npm test` (Vitest): actualizare `src/app/tokens.test.ts` și `src/app/contrast.test.ts` pentru paleta **Prună & Teal** (Light + Dark) + teste unitare pentru primitivele Bento.
- `npm run build && npm run test:e2e` (Playwright pe `out/`): validare fluxuri principale, absența overflow-ului la `360 px`, zone `≥ 44 px` și comutarea Light/Dark.
