# 021 — Redesign complet Bento Modular & Expresiv (Prună & Teal)

**Document de design:** `docs/REDESIGN_BENTO_2026-12-01.md`  
**Ramură recomandată:** `claude/redesign-bento` (din `main` curat)

---

## Etapa 0 — Baseline & Izolare
1. Verifică modificările necomise existente pe `main` (commit separat sau stash, după decizia proprietarului).
2. Rulează baseline-ul pe `main`:
   - `npm test`
   - `npm run typecheck`
   - `npm run lint`
3. Creează ramura `claude/redesign-bento`.

## Etapa 1 — Tokeni CSS „Prună & Teal” & Primitive Bento (`src/app/globals.css`, `src/components/ui/`)
1. Actualizează tokenii în `src/app/globals.css` pentru paleta **Prună & Teal** (Light `#F7F6F9` + `#6D3B8E` + `#1D7A74`; Dark `#141118` + lavandă + mentă/teal), raze Bento (`--radius-bento: 22px`, `--radius-pill: 999px`) și clase utilitare de suprafață.
2. Actualizează și verifică `src/app/tokens.test.ts` și `src/app/contrast.test.ts` (WCAG AA în Light și Dark).
3. Creează / unifică primitivele UI în `src/components/ui/`:
   - `BentoGrid` (`1 col` mobil liste, `2 col` mobil metrici scurte `360–430 px`, `2–3 col` desktop)
   - `BentoCard` (`default`, `tint`, `hero`, `interactive`)
   - `StatTile` (`tabular-nums`, iconiță în pastilă, etichetă scurtă)
   - `BottomSheet` (acțiuni cu o singură mână, `≥ 44 px` touch targets)
   - `CategoryBadge` / `StatusPill`
4. Adaugă teste unitare pentru primitivele Bento; verifică `npm test && npm run typecheck && npm run lint`.

## Etapa 2 — Shell & Navigație (`src/components/app/`, `src/app/layout.tsx`)
1. Redesenează header-ul compact mobil (titlu + indicator discret offline/sync + acces `Gospodărie`/Setări) și bara inferioară tip *floating dock* (`Acasă`, `Cumpărături`, `Rețete`, `Plan`, `Cămara`, cu zone `≥ 44 px`).
2. Redesenează rail-ul lateral desktop + containerul principal responsiv.
3. Verifică `npm test && npm run typecheck && npm run lint`.

## Etapa 3 — Ecranele Principale (Bento)
1. **`Acasă`** (`src/app/page.tsx`, `src/components/home/`): Hero card „Azi la masă”, 2 `StatTile` („De cumpărat” + „Buget rămas”), card „Expiră curând”, acțiuni rapide (`+ Produs`, `+ Cheltuială`) și acces direct la `Buget`.
2. **`Cumpărături`** (`src/app/cumparaturi/`, `src/components/shopping/`): adăugare rapidă cu o singură mână, grupare pe raioane/magazine cu `CategoryBadge`, rânduri `≥ 44 px` pentru bifat în magazin, bară fixă de total/finalizare.
3. **`Rețete` & `Plan`** (`src/app/retete/`, `src/app/plan/`, `src/components/recipes/`): carduri Bento cu timp, porții și badge „Poți găti acum”, `BottomSheet` pentru „Am gătit”; blocuri pe zile în `Plan` + buton „Generează lista”.
4. **`Cămara` & `Buget`** (`src/app/camara/`, `src/app/buget/`, `src/components/pantry/`, `src/components/budget/`): badge-uri prospețime/expirare + locații în `Cămara`; rezumat Bento lunar + defalcare pe categorii în `Buget`.
5. Verifică după fiecare sub-etapă: `npm test && npm run typecheck && npm run lint`.

## Etapa 4 — Ecranele Secundare & Stări Finale
1. Aliniază `Autentificare`, `Gospodărie`, `Ghid`, `Admin`, `Confidențialitate`, `Termeni`, `Offline` la `BentoCard`, formulare și mesaje calde unitare.
2. Verifică stările goale (*empty states*), stările de eroare și absența overflow-ului la `360 px` în Light & Dark.

## Etapa 5 — Verificare Completă & E2E
1. Actualizează testele E2E din `e2e/` unde structura DOM s-a schimbat; adaugă verificări pentru `360 px` (zero overflow orizontal) și Light/Dark.
2. Rulează suita completă:
   - `npm test`
   - `npm run typecheck`
   - `npm run lint`
   - `npm run build`
   - `npm run test:e2e`
