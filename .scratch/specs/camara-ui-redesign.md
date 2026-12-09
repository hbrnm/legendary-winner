# Spec: Cămara Complete UI/UX Redesign (Warm Editorial Pantry)

## 1. Problem Statement
Cămara (`legendary-winner-main`) is a mobile-first (`360px+`), offline-capable Romanian household PWA (Next.js 16 App Router static export, React 19, Tailwind CSS v4, Dexie, Supabase). While its domain logic and offline sync are mature, the UI currently suffers from four structural problems:
1. **Home screen overload (`src/components/home/home-screen.tsx`)**: `HomeScreen` stacks 8+ blocks simultaneously (cooking resume banner, 3 `StatTile`s, today's meal hero, ready-to-cook card, active shopping list with inline `ProductSearch`, expiring pantry items + recipe pills, family budget card, `HomeCalories`, and `HomeProtocolZero`). On `360px` viewports, urgent daily actions are buried under secondary modules.
2. **Token & CSS fragmentation (`globals.css`, `brand.css`, `navigation.css`)**: `src/app/globals.css` defines a Plum & Teal Bento palette, which `src/app/brand.css` partially overrides with Material-3 lavender/purple (`#6750A4`), while `src/app/navigation.css` applies fragile attribute-selector overrides (e.g., `dialog[aria-label="Jurnal calorii"]`) and forces a narrow `90%` (`max-width: 360px`, `56px` height) floating pill bottom bar.
3. **Mobile navigation crowding (`src/components/app/shell.tsx`)**: Inside the `324px`-wide floating pill on a `360px` screen, the 5 `NAV` items (`Acasă`, `Rețete`, `Cămară`, `Cumpărături`, `Buget`) get ~`62px` each with `46px` height—tight for `48dp` Android touch targets and cramped for the 11-character label `Cumpărături`.
4. **Inconsistent quick-capture entry point (`src/components/capture/capture-host.tsx`)**: `CaptureHost` renders inline via `captureRef` on `/` and differently on other routes, making receipt OCR (`/cumparaturi/bon/`), barcode scanning, and quick expense/pantry entry harder to reach with one thumb.

---

## 2. Proposed Solution
Redesign Cămara around a unified **"Warm Editorial Pantry"** design system and a focused, thumb-first mobile information architecture:
- **Single-source design tokens**: Consolidate `globals.css`, `brand.css`, and `navigation.css` into one canonical token system in `src/app/globals.css` (plus matching `THEME_COLORS` in `src/lib/theme.ts`), preserving full compliance with `src/app/tokens.test.ts` and `src/app/contrast.test.ts`.
- **Full-width anchored mobile dock + consistent quick capture**: Replace the narrow floating pill with a full-width, safe-area-aware bottom navigation bar (`5` concise tabs: `Acasă`, `Listă`, `Cămară`, `Rețete`, `Buget`) paired with a predictable `52×52px` quick-capture FAB (`CaptureHost`) above the bar on the right.
- **Progressive disclosure on `Acasă` ("Panoul de Azi")**: Limit `/` to 4 high-signal blocks (context banner, current meal hero, active shopping list card, and a 2-column Budget + Pantry pulse row), moving `HomeCalories` and `HomeProtocolZero` out of the Home scroll into `/sanatate/` with a lightweight entry point.
- **Task-optimized sub-screens**:
  - `Listă` (`/cumparaturi/` & `/cumparaturi/lista/`): Explicit `Planificare` vs `În magazin` mode with `52px`-tall rows, `48×48px` hit targets, and a sticky bottom checkout bar (`Finalizează & mută în cămară` / `Scanează bonul`).
  - `Cămară` (`/camara/`): Expiry-first filter chips (`Expiră curând`, `Toate`, `Frigider`, `Cămară`, `Congelator`), 1-tap `-1` / `Consumat` row actions, and a contextual `Ce pot găti cu ele?` bridge.
  - `Rețete & Plan` (`/retete/`, `/plan/`): Segmented top switcher (`Planul săptămânii` | `Rețete` | `Din cămară`) and distraction-free cooking mode (`hideMobileNav`).
  - `Buget` (`/buget/`): Monthly pace indicator (*spent % vs day of month*) with `tabular-nums` alignment.

---

## 3. User Stories
1. **As a household member on a 360px phone**, I want `Acasă` to show only my most urgent daily actions (current meal, active list, expiring items, budget pulse), so that I can act in under 5 seconds without endless scrolling.
2. **As a shopper in a supermarket**, I want a dedicated `În magazin` mode on my active shopping list with large `48×48px` tap targets and a sticky checkout bar, so that I can check off items one-handed and move them to my pantry or scan the receipt immediately.
3. **As a home cook**, I want to filter `Cămară` by `Expiră curând` and tap `Ce pot găti cu ele?` or `-1 / Consumat` directly on an item row, so that I reduce food waste without navigating into detail pages.
4. **As a meal planner**, I want `Planul săptămânii` (`/plan/`) accessible directly via a segmented control inside `Rețete`, so that weekly planning, browsing recipes, and cooking from pantry stock feel like one cohesive workflow.
5. **As a user on any tab**, I want a consistent, thumb-reachable quick-capture button (`+` / `Scanează bon`) that opens `CaptureHost`, so that logging a receipt, adding a list item, or recording an expense works identically everywhere.
6. **As a user with low vision or dark-mode preference**, I want every text, icon, and surface pair in both `luminos` and `intunecat` themes to pass WCAG AA contrast (`>= 4.5:1` text, `>= 3:1` UI) and respect `prefers-reduced-motion`.

---

## 4. Implementation Decisions

### Architecture & Modules
- **Token & CSS Consolidation**:
  - Merge `src/app/brand.css` overrides and `src/app/navigation.css` layout rules into `src/app/globals.css` (or keep `brand.css` strictly for `@theme inline` font mappings without conflicting color overrides).
  - Remove fragile DOM/attribute selectors (`dialog[aria-label="Jurnal calorii"] ...`) from `navigation.css`; move sticky dialog summary styling into the `HomeCalories` / journal dialog component using semantic classes.
  - Update `THEME_COLORS` in `src/lib/theme.ts` to match the unified `--bg` values (`#F8F6F2` light, `#121110` dark).
- **Navigation Shell (`src/components/app/shell.tsx`)**:
  - Update `NAV` labels to concise 1-word Romanian labels: `Acasă` (`/`), `Rețete` (`/retete/` or `/plan/`), `Cămară` (`/camara/`), `Listă` (`/cumparaturi/`), `Buget` (`/buget/`).
  - Replace `.app-mobile-nav` floating pill with a full-width anchored bottom dock (`min-height: 56px` + `env(safe-area-inset-bottom, 0px)`), `>= 48px` touch targets per tab, and `1px solid var(--line)` top border.
  - Standardize `CaptureHost` trigger: remove `captureRef` inline slot from `HomeScreen` header and render a consistent floating/docked `52×52px` capture button (`bottom: calc(68px + env(safe-area-inset-bottom, 0px))`, `right: 16px`) when `hideMobileNav` is false.
- **Home Screen (`src/components/home/home-screen.tsx`)**:
  - Refactor `HomeScreen` into 4 clean sections:
    1. Context Banner (either active `data.cooking` resume banner OR `expiringSoon` alert strip with link to `/retete/`).
    2. `Azi la masă` hero card (current meal slot from `useMealTime()`, `Am gătit` / `Alege masa` CTA, max 2 compact links for other planned slots).
    3. `Lista ta activă` card (progress bar, `ProductSearch` quick add, `Deschide modul magazin` CTA).
    4. 2-column `BentoGrid` pulse row (`Buget rămas` + `În cămară`).
  - Remove `HomeCalories` and `HomeProtocolZero` from `HomeScreen` (keep them on `/sanatate/`, accessible via `/gospodarie/` or a subtle header/settings entry).
- **Shopping, Pantry, Recipes, Budget Screens**:
  - `src/app/cumparaturi/lista/page.tsx` & shopping components: Add `Planificare | În magazin` mode toggle (`useState`, optionally persisted in `localStorage`) and sticky bottom action bar when `checkedCount > 0`.
  - `src/app/camara/page.tsx` & pantry components: Add expiry-first filter chips and inline `-1` / `Consumat` quick action buttons (`min-h-12 min-w-12`).
  - `src/app/retete/page.tsx` & `src/app/plan/page.tsx`: Add shared segmented navigation bar (`Plan` | `Rețete` | `Din cămară`) at the top of both routes.
  - `src/app/buget/page.tsx`: Add monthly pace comparison (`used_pct` vs `(dayOfMonth / daysInMonth) * 100`) using `tabular-nums`.

### Data Models & Schema
- **No database or Dexie schema changes** (`src/lib/db/`, `supabase/migrations/` remain untouched). All redesign changes are strictly presentation, navigation, and client UI state.

### API & Protocol Contracts
- **No API, Edge Function, or sync protocol changes**. Existing services (`src/lib/services/shopping.ts`, `kitchen.ts`, `pantry-exceptions.ts`, `expenses.ts`) and `CaptureHost` event contracts (`src/components/capture/events.ts`) are reused as-is.

### Security & Permissions
- Must preserve all CSP rules (`vercel.json`), zero external font CDNs (keep local `Inter` and `Plus Jakarta Sans` via `src/app/fonts.ts`), and zero hardcoded colors/shadows (`tokens.test.ts`).

### Error Handling & Accessibility
- All interactive elements `>= 48×48px` (`min-h-12 min-w-12`) with `>= 8px` spacing.
- Decorative icons beside visible text must carry `aria-hidden="true"`; icon-only buttons must have descriptive `aria-label` in warm Romanian ("tu" form).
- Support `@media (prefers-reduced-motion: reduce)` by disabling scale/slide transitions while keeping instant state changes accessible.

---

## 5. Testing Seams & Verification
- **Unit / Contract Seams**:
  - `npm test` (Vitest):
    - `src/app/tokens.test.ts` — guarantees zero raw hex/rgb/Tailwind palette colors, zero `backdrop-blur`, zero `font-mono`, and zero standard `shadow-*` classes across all modified `.tsx` files.
    - `src/app/contrast.test.ts` — verifies WCAG AA contrast (`>= 4.5:1` / `>= 3:1`) for every semantic token pair in both `:root` (`luminos`) and `:root[data-theme="intunecat"]` inside `src/app/globals.css`.
  - `npm run typecheck` (`tsc --noEmit`) and `npm run lint`.
- **Integration / End-to-End**:
  - `npm run build` (static export to `out/`).
  - `npm run test:e2e` (Playwright against `out/`) — verify navigation across all 5 tabs at `360×640` mobile viewport, `HomeScreen` rendering, shopping list check-off, pantry expiry filter, and capture sheet opening.
- **Manual Verification Steps**:
  1. Test at `360px` width in both `luminos` and `intunecat` themes (no horizontal overflow, no truncated nav labels, bottom dock clears `env(safe-area-inset-bottom)`).
  2. Verify keyboard tab order, skip-link (`Sari la conținutul principal`), and `focus-visible` outlines.
  3. Toggle OS/browser `prefers-reduced-motion: reduce` and confirm zero jarring motion.

---

## 6. Out of Scope
- Backend/Supabase schema migrations, RLS policy changes, or new sync tables.
- New domain calculations (nutrition, budget formulas, OCR parsing logic).
- Rewriting `src/app/admin/`, `src/app/autentificare/`, `src/app/termeni/`, or `src/app/confidentialitate/` beyond inheriting the updated global tokens.
- Adding external animation libraries (e.g., GSAP/Framer Motion) or external icon/font CDNs.

---

## 7. Governing Decisions & References
- `CLAUDE.md` — Mobile-first `360px`, `>= 44px` (upgraded to `48px` in this redesign) touch targets, Romanian warm "tu" copy, token-only CSS from `src/app/globals.css`, static export `out/`.
- `src/app/tokens.test.ts` — Automated enforcement of semantic token usage.
- `src/app/contrast.test.ts` — Automated WCAG AA contrast enforcement for light & dark themes.
- `ui-ux-pro-max` (`references/pro-rules.md`) — Vector-only icons, `48dp` touch targets, safe-area compliance, `8px` spacing rhythm, `tabular-nums` for numeric data.
