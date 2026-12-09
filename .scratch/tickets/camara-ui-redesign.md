# Tickets: Cămara Complete UI/UX Redesign

Source spec: [camara-ui-redesign.md](../../.scratch/specs/camara-ui-redesign.md)

## Dependency Graph

```text
[TICKET-01: Unified Design Tokens & Contrast]
                    │
                    ▼
[TICKET-02: Anchored Mobile Dock & Capture FAB]
        │           │           │           │
        ▼           ▼           ▼           ▼
  [TICKET-03] [TICKET-04] [TICKET-05] [TICKET-06]
   Acasă Hub   Listă Shop   Cămară     Rețete/Buget
```

---

### [TICKET-01] Unify "Warm Editorial Pantry" Design Tokens & Theme Metadata

- **Goal**: Consolidate the conflicting color definitions across `globals.css` and `brand.css` into a single, WCAG AA-compliant "Warm Editorial Pantry" palette in both `luminos` and `intunecat` modes, and sync browser `themeColor` metadata.
- **Blocked by**: None
- **Unblocks**: TICKET-02, TICKET-03, TICKET-04, TICKET-05, TICKET-06

#### Vertical Scope (What to touch)
- **Data / Schema**: None
- **API / Logic**: `src/lib/theme.ts` (`THEME_COLORS.luminos` -> `#F8F6F2`, `THEME_COLORS.intunecat` -> `#121110`)
- **UI / Client**:
  - `src/app/globals.css`: Update `:root`, `@media (prefers-color-scheme: dark)`, and `:root[data-theme="intunecat"]` with the unified Warm Editorial Pantry tokens (`--bg`, `--surface`, `--surface-2`, `--ink`, `--ink-2`, `--brand`, `--sprout`, `--info`, `--warn`, `--accent`, `--line`, `--radius-bento: 20px`), plus `@media (prefers-reduced-motion: reduce)` baseline.
  - `src/app/brand.css`: Remove duplicate color overrides so it only provides `@theme inline` font mappings (`--font-sans`, `--font-heading`) and typography rules.
- **Tests**: Run `src/app/contrast.test.ts` and `src/app/tokens.test.ts` (adjust `PAIRS` only if new semantic tokens are added, never relaxing `4.5:1` / `3:1` thresholds).

#### Acceptance Criteria
- [ ] All color tokens live in `src/app/globals.css` with zero conflicting overrides in `src/app/brand.css`.
- [ ] `src/app/contrast.test.ts` passes for both light and dark modes (`>= 4.5:1` text, `>= 3:1` UI).
- [ ] `src/app/tokens.test.ts` passes with zero violations.
- [ ] Zero typecheck or lint errors.

#### Verification Command
```bash
npx vitest run src/app/contrast.test.ts src/app/tokens.test.ts && npm run typecheck && npm run lint
```

---

### [TICKET-02] Anchored Mobile Dock & Consistent Capture FAB

- **Goal**: Replace the narrow `90%` floating pill bottom navigation with a full-width, safe-area-aware mobile dock (`5` concise tabs, `>= 48×48px` hit targets) and give `CaptureHost` a consistent `52×52px` floating action trigger across all main routes.
- **Blocked by**: TICKET-01
- **Unblocks**: TICKET-03, TICKET-04, TICKET-05, TICKET-06

#### Vertical Scope (What to touch)
- **Data / Schema**: None
- **API / Logic**: None (reuse `src/components/capture/events.ts`)
- **UI / Client**:
  - `src/components/app/shell.tsx`: Update `NAV` labels (`Acasă`, `Rețete`, `Cămară`, `Listă`, `Buget`), remove `captureTarget` prop dependency if no longer needed inline, and ensure `aria-hidden="true"` on decorative nav icons.
  - `src/app/navigation.css` (and/or `src/app/globals.css`): Replace `.app-mobile-nav` `width: 90%; max-width: 360px` pill with a full-width anchored bottom dock (`min-height: 56px`, `padding-bottom: env(safe-area-inset-bottom, 0px)`, `1px solid var(--line)` top border, `min-h-12` items); remove fragile `dialog[aria-label="Jurnal calorii"]` selector hacks and move sticky summary styling into the dialog component itself.
  - `src/components/capture/capture-host.tsx`: Render a consistent `52×52px` (`size-13` / `min-h-12 min-w-12`) quick-capture trigger positioned cleanly above the bottom dock on the right (`bottom: calc(68px + env(safe-area-inset-bottom, 0px))`) when mobile nav is visible.
- **Tests**: Add/update mobile viewport (`360×640`) navigation E2E assertion in `e2e/` verifying all 5 tabs fit without horizontal overflow or label truncation and `CaptureHost` sheet opens on tap.

#### Acceptance Criteria
- [ ] At `360px` width, all 5 bottom tabs (`Acasă`, `Rețete`, `Cămară`, `Listă`, `Buget`) fit cleanly with `>= 48px` tap height and zero text truncation.
- [ ] `CaptureHost` trigger is consistently reachable in the bottom-right thumb zone across all 5 tabs.
- [ ] `src/app/tokens.test.ts` passes with zero hardcoded colors/shadows.
- [ ] `npm run build` and `npm run test:e2e` pass.

#### Verification Command
```bash
npm test && npm run typecheck && npm run build && npm run test:e2e
```

---

### [TICKET-03] Redesign `Acasă` ("Panoul de Azi") to 4 Priority Blocks

- **Goal**: Declutter `HomeScreen` from 8+ stacked cards down to 4 high-signal blocks (`Context Banner`, `Azi la masă`, `Lista ta activă`, and 2-column `Buget + Cămară` pulse row) and keep `HomeCalories` / `HomeProtocolZero` exclusively in `/sanatate/`.
- **Blocked by**: TICKET-02
- **Unblocks**: None

#### Vertical Scope (What to touch)
- **Data / Schema**: None
- **API / Logic**: Reuse existing `useData` query in `src/components/home/home-screen.tsx` and `src/components/home/home-model.ts`.
- **UI / Client**:
  - `src/components/home/home-screen.tsx`: Remove `captureRef` header slot, `HomeCalories`, and `HomeProtocolZero` from `HomeScreen`. Consolidate `data.cooking` and `data.urgentPreview` into a single priority Context Banner; simplify `Azi la masă` to the active meal slot + max 2 compact slot links; keep `Lista ta activă` with inline `ProductSearch` + `Deschide modul magazin` CTA; render `Buget rămas` and `În cămară` as a balanced 2-column `BentoGrid` pulse row with `tabular-nums`.
  - `src/app/page.tsx`: Remove `captureTarget` state wiring if `CaptureHost` no longer mounts inline in `HomeScreen`.
  - `src/app/sanatate/page.tsx`: Ensure `HomeCalories` and `HomeProtocolZero` remain accessible and linked cleanly from `/gospodarie/`.
- **Tests**: Update any home component unit tests and verify `e2e/` home assertions pass.

#### Acceptance Criteria
- [ ] `HomeScreen` renders at most 4 main content blocks above/near the fold on `360×640`.
- [ ] All numeric values (budget RON, pantry count, shopping counts) use `tabular-nums`.
- [ ] `HomeCalories` and `HomeProtocolZero` are no longer rendered on `/`, while `/sanatate/` remains functional.
- [ ] `npm test`, `npm run typecheck`, `npm run build`, and `npm run test:e2e` pass.

#### Verification Command
```bash
npm test && npm run typecheck && npm run build && npm run test:e2e
```

---

### [TICKET-04] `Listă` In-Store Mode & Sticky Checkout Bar

- **Goal**: Add an explicit `Planificare | În magazin` mode toggle on the active shopping list screen, enlarging in-store row tap targets to `>= 48×48px` and adding a sticky bottom bar for 1-tap checkout (`Finalizează & mută în cămară` / `Scanează bonul`).
- **Blocked by**: TICKET-02
- **Unblocks**: None

#### Vertical Scope (What to touch)
- **Data / Schema**: None
- **API / Logic**: Reuse existing list check-off, pantry transfer, and receipt OCR navigation (`/cumparaturi/bon/`) from `src/lib/services/shopping.ts`.
- **UI / Client**:
  - `src/app/cumparaturi/lista/page.tsx` (and its list view component under `src/components/shopping/`): Add `Planificare | În magazin` segmented toggle; in `În magazin` mode, render `>= 52px` rows with `48×48px` checkboxes, clear `tabular-nums` running total, and a sticky bottom action bar above the mobile dock when `checkedCount > 0`.
- **Tests**: Add unit/component test for `În magazin` mode toggle & sticky bar visibility when items are checked; verify `tokens.test.ts` passes.

#### Acceptance Criteria
- [ ] Users can toggle between `Planificare` and `În magazin` on `/cumparaturi/lista/`.
- [ ] Every interactive row checkbox in `În magazin` mode meets `>= 48×48px` touch target size.
- [ ] Sticky checkout bar appears when `checkedCount > 0` without overlapping the bottom mobile dock.
- [ ] `npm test`, `npm run typecheck`, and `npm run build` pass.

#### Verification Command
```bash
npm test && npm run typecheck && npm run build
```

---

### [TICKET-05] `Cămară` Expiry-First Filter Chips & Inline Quick Actions

- **Goal**: Prioritize anti-waste workflows on `/camara/` with expiry-first filter chips (`Expiră curând`, `Toate`, `Frigider`, `Cămară`, `Congelator`), 1-tap `-1 / Consumat` buttons on item rows, and a `Ce pot găti cu ele?` bridge to recipes.
- **Blocked by**: TICKET-02
- **Unblocks**: None

#### Vertical Scope (What to touch)
- **Data / Schema**: None
- **API / Logic**: Reuse `expiringSoon` / `expiryState` (`src/lib/domain/pantry.ts`) and pantry quantity update/consume services (`src/lib/services/pantry-exceptions.ts` / `kitchen.ts`).
- **UI / Client**:
  - `src/app/camara/page.tsx` (and pantry list components under `src/components/pantry/`): Add horizontal scrollable filter chips (`min-h-11` / `48px` touch target) with `Expiră curând (N)` first; add semantic expiry badges (`Azi`, `2 zile`, `OK`), `tabular-nums` quantities, inline `-1` / `Consumat` button (`min-h-12 min-w-12`), and contextual `Ce pot găti cu ele?` link when `Expiră curând` is active.
- **Tests**: Add unit/component test verifying filter chip counts and 1-tap quantity decrement; verify `tokens.test.ts` passes.

#### Acceptance Criteria
- [ ] `Expiră curând` chip displays accurate count and filters to expiring/expired items.
- [ ] Users can decrement or mark an item consumed in 1 tap from the list row (`>= 48×48px` target).
- [ ] Zero hardcoded colors/shadows (`tokens.test.ts` green).
- [ ] `npm test`, `npm run typecheck`, and `npm run build` pass.

#### Verification Command
```bash
npm test && npm run typecheck && npm run build
```

---

### [TICKET-06] Unified `Rețete & Plan` Switcher & `Buget` Monthly Pace Indicator

- **Goal**: Connect `/plan/` and `/retete/` with a shared segmented navigation bar (`Plan` | `Rețete` | `Din cămară`) and add a monthly spending pace indicator (`used_pct` vs day-of-month progress) with `tabular-nums` on `/buget/`.
- **Blocked by**: TICKET-02
- **Unblocks**: None

#### Vertical Scope (What to touch)
- **Data / Schema**: None
- **API / Logic**: Reuse `readyToCook` (`src/lib/domain/recipes.ts`) and `budgetStatus` (`src/lib/domain/budget.ts`).
- **UI / Client**:
  - `src/app/retete/page.tsx` & `src/app/plan/page.tsx` (and shared header component under `src/components/recipes/`): Add a 3-way segmented control (`Planul săptămânii` | `Rețete` | `Din cămară`) with `>= 48px` touch targets.
  - `src/app/buget/page.tsx` (and budget summary component under `src/components/budget/`): Add monthly pace indicator comparing budget spent % against current day-of-month % using `tabular-nums` and semantic tokens (`--info`, `--warn`, `--accent`).
- **Tests**: Add unit test for monthly pace calculation/label and verify `tokens.test.ts`, `typecheck`, and `build` pass.

#### Acceptance Criteria
- [ ] Navigating between `Plan`, `Rețete`, and `Din cămară` works in 1 tap from `/retete/` and `/plan/`.
- [ ] `/buget/` displays the monthly pace comparison clearly in Romanian ("tu" tone) with `tabular-nums`.
- [ ] `npm test`, `npm run typecheck`, `npm run build`, and `npm run test:e2e` pass.

#### Verification Command
```bash
npm test && npm run typecheck && npm run build && npm run test:e2e
```
