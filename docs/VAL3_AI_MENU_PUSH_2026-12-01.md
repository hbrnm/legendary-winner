# Valul 3 — AI Governance, Meniu automat 7 zile & Notificări Push / Foto mese

**Data:** 2026-12-01

## 1. AI Governance (`Etapa 3.1`)
Orice propunere automată sau AI respectă contractul unitar `AiProposal<T>` (`src/lib/domain/ai-governance.ts`) și este prezentată prin `AIProposalCard`:
- **Rezumat clar** al propunerii.
- **Surse de date folosite** (ex. cămară, expirări, buget, alergeni familie).
- **Nivel de încredere** (`ridicata` / `medie` / `scazuta`) și **notă de incertitudine**.
- **Posibile erori / limitări** afișate explicit.
- **Confirmare obligatorie** — nicio propunere nu scrie automat în planul de mese sau în jurnalul caloric fără acordul explicit al utilizatorului.

## 2. Generator meniu 7 zile (`Etapa 3.1`)
- **Motor local offline-first** (`src/lib/domain/menu-generator.ts`):
  - Exclude strict rețetele incompatibile cu alergenii familiei (`evaluateRecipeAllergens(r, ..., familyProfiles).status === "alergen"`).
  - Prioritizează rețetele care folosesc produse ce expiră curând (`cookingPriorities`) și produse aflate deja în cămară.
  - Ține cont de bugetul rămas (preferând rețete cu cost estimat mic / acoperite de cămară) și evită repetarea aceleiași rețete în zile consecutive.
  - Prezentat în `/plan/` printr-un `AIProposalCard`, aplicat în `meal_plan_items` doar după confirmare.

## 3. Notificări Push VAPID & Foto mese (`Etapa 3.2`)
- **Notificări Push (VAPID):**
  - `src/sw/sw.template.js`: ascultă evenimentele `push` și `notificationclick`.
  - `push_subscriptions` în Supabase (migrare cu RLS per utilizator + gospodărie).
  - UI de activare/dezactivare în `/gospodarie/` (`src/lib/services/push.ts`), cu mesaj clar când `NEXT_PUBLIC_VAPID_PUBLIC_KEY` lipsește.
  - Edge Function `send-push-alerts` (`src/lib/server/send-push-alerts.ts` → `supabase/functions/send-push-alerts/`) pregătită pentru alerte de expirări și depășiri de buget.
- **Estimare foto mese (doar pentru jurnalul caloric adult):**
  - Edge Function `estimate-meal-photo` (`src/lib/server/estimate-meal-photo.ts` → `supabase/functions/estimate-meal-photo/`) folosind Gemini Vision, cu interval caloric (`kcal_min`–`kcal_max`), macronutrienți, nivel de încredere și posibile erori.
  - Integrare în `src/components/calories/journal.tsx` cu `AIProposalCard` și fallback manual/demonstrativ offline.
