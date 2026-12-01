<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Reguli de proiect și rutare skill-uri (Cămara)

Consultă [`CLAUDE.md`](./CLAUDE.md) pentru principiile de lucru, arhitectură, securitate, UI (`360 px`, tokeni CSS în `src/app/globals.css`) și verificări.

### Skill-uri și roluri de domeniu disponibile (instalate global în `~/.agents/skills/` și `~/.gemini/antigravity/skills/`, plus `.agents/skills/` local)
Încarcă doar skill-ul/rolul relevant pentru sarcina curentă:
- **Planificare / Design:** `brainstorming` (înainte de schimbări mari)
- **UI/UX & Mobil:** `ui-ux-pro-max`, `design-mobile-apps`, `ui-taste`, `tailwind-patterns`, `nextjs-best-practices`
- **Critică obiectivă:** `anti-sycophancy`
- **PWA & Offline:** `progressive-web-app`
- **Securitate, Supabase & Verificare:** `supabase-postgres-best-practices`, `security-audit`, `playwright-skill`, `verification-before-completion`
- **Roluri de domeniu:**
  - `dietitian-nutritionist` — calorii, macronutrienți, catalog nutrițional (`src/data/nutrition*.ts`, `src/components/calories/`)
  - `chef-head-cook` — rețete, porții, păstrare/expirare în cămară (`src/data/recipes/`, `src/app/camara/`)
  - `budget-analyst` — bugetul familiei și analiza cheltuielilor (`src/app/buget/`, `src/lib/domain/budget.ts`)
  - `application-security-engineer` — CSP (`vercel.json`), RLS, Edge Functions (`supabase/functions/`)
  - `domain-expert-router` — rutare punctuală dacă apare o nevoie nouă de domeniu

**Restricție:** Nu instala în repo sau global roluri și skill-uri din afara stack-ului/domeniului Cămara (ex. alte framework-uri web/mobile, game engines, Web3, roluri O*NET neaplicabile).

