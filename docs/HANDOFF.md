# Handoff tehnic — Cămara (`legendary-winner`)

Data: 30 noiembrie 2026

## 1. Stare repository și branch

- **Repo:** `https://github.com/hbrnm/legendary-winner`
- **Branch activ:** `main` (sincronizat cu `origin/main`)
- **Ultimul commit:** `8aba54d` (`test(e2e): ancorează selectorul pentru butonul Omletă în calorii.spec.ts`)
- **Issue-uri deschise pe GitHub:** niciunul

### Ultimele commit-uri pe `main`

| Commit | Dată | Rezumat |
|---|---|---|
| `8aba54d` | 30 nov. 2026 | `test(e2e): ancorează selectorul pentru butonul Omletă în calorii.spec.ts` |
| `78394e9` | 30 nov. 2026 | `fix(calorii): elimină setState sincron din useEffect în journal` |
| `46f8346` | 30 nov. 2026 | `feat(calorii): adăugare pe fiecare masă și flux continuu pentru mai multe intrări` |
| `d5f97e1` | 28 nov. 2026 | `fix(calorii): rezolvă suprapunerea câmpului de dată cu butonul de obiectiv pe mobil (#144)` |
| `d7764ea` | 27 nov. 2026 | `feat(security): collect CSP report-only violations (#143)` |
| `9b85ed4` | 27 nov. 2026 | `security: require egress proxy for recipe imports (#142)` |
| `607ffda` | 27 nov. 2026 | `security: remedieri audit 27 nov. (rol membri, Storage deletion, cotă nutriție, CSP, SHA-256 CI) (#141)` |
| `50acb44` | 27 nov. 2026 | `Afișează direct categoria Diverse în Buget (#140)` |

## 2. Modificări recente importante

### Jurnal de calorii (`46f8346`, `78394e9`, `8aba54d`)
- **Fișiere:** `src/components/calories/journal.tsx`, `src/components/calories/journal.test.tsx`, `e2e/calorii.spec.ts`
- **Comportament:**
  - Fiecare slot de masă (`MEAL_SLOTS`) este afișat permanent cu un buton dedicat `+ Adaugă` (`aria-label="Adaugă la <Masă>"`), în locul butonului unic `Adaugă mâncare`.
  - `AddFoodPicker` primește `initialMeal`, are selector pentru `Masă țintă`, afișează contorul de intrări adăugate (`1 intrare adăugată`, `2 intrări adăugate` etc.), suportă adăugare rapidă (`Adaugă rapid <nume>`) și rămâne deschis după salvare (`keepOpen`) până la apăsarea butonului `Gata`.
  - `EntryForm` este remontat prin `key={`manual-${date}-${meal}-${addedCount}`}` (fără `setState` sincron în `useEffect`, conform regulii ESLint `react-hooks/set-state-in-effect`).

### Securitate și Buget (`#140`–`#143`)
- Colectare rapoarte CSP report-only (`src/lib/server/csp-report.ts`, `supabase/functions/csp-report/`, `docs/CSP_REPORTING.md`, `vercel.json`).
- Impunere egress proxy pentru importul de rețete (`src/lib/server/import-recipe.ts`, `supabase/functions/import-recipe/`).
- Remedieri audit 27 nov. (`supabase/migrations/20261127051921_security_audit_remediation.sql`, `docs/security-audit-2026-11-27/REPORT.md`).
- Afișare directă a categoriei `Diverse` în Buget (`src/app/buget/page.tsx`, `src/lib/domain/budget.ts`).

## 3. Stare CI (GitHub Actions)

- **Ultimul run:** `46446407136` (pe commit `8aba54d`, `main`) — **SUCCESS** (`5m 53s`)
  - `npm run lint` ✓
  - `npm run typecheck` ✓
  - `npm test` ✓
  - `npm run test:db` ✓
  - `npm run build` ✓
  - `npm run test:e2e` ✓ (Playwright, 107 teste)
  - `E2E cu Supabase local` ✓
- **Warning-uri ESLint existente (non-blocante):**
  - `src/app/camara/bulk-delete.test.tsx`: `_ctx`, `_ids` (`@typescript-eslint/no-unused-vars`)
  - `src/app/camara/page.test.tsx`: `_ctx`, `_id` (`@typescript-eslint/no-unused-vars`)

## 4. Mediu local (această mașină)

- **Node.js / npm:** `v22.23.5` / `10.9.9` instalate prin `nvm` în `/home/laudat/.nvm` (alias `default -> 22`)
- **GitHub CLI (`gh`):** `/home/laudat/.local/bin/gh` (autentificat)
- **Git config local repo:** `user.name = hbrnm`, `user.email = a43084813@gmail.com`
- **Dependențe:** `node_modules` prezent
- **Server dev:** pornit cu `npm run dev` (`node scripts/copy-ocr.mjs && next dev`, Next.js `16.4.6` Turbopack) pe `http://localhost:3000`

### Comenzi principale (`package.json`)

```bash
npm run dev        # Server local pe http://localhost:3000
npm run lint       # ESLint
npm run typecheck  # TypeScript (tsc --noEmit)
npm test           # Vitest (unit tests)
npm run test:db    # Vitest DB tests (vitest.db.config.ts)
npm run build      # Build producție + service worker
npm run test:e2e   # Playwright E2E
```

## 5. Pași următori recomandați

1. **Verificare manuală în browser** pe `http://localhost:3000` pentru fluxul nou din jurnalul de calorii (butoane `+ Adaugă` per masă, adăugare rapidă, buton `Gata`).
2. **Monitorizare rapoarte CSP report-only** înainte de trecerea politicii CSP din `Report-Only` în mod `Enforce` (vezi `docs/CSP_REPORTING.md`).
3. **Curățenie minoră (opțional):** eliminarea celor 6 warning-uri `no-unused-vars` din `src/app/camara/bulk-delete.test.tsx` și `src/app/camara/page.test.tsx`.
4. **Decizie repo:** hotărăște dacă `docs/HANDOFF.md` rămâne doar local sau îl comitem pe `main`.
