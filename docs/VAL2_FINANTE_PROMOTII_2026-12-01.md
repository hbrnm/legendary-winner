# Valul 2 — Finanțe mature & Optimizare cumpărături

**Data:** 2026-12-01  
**Roluri aplicate:** `@brainstorming` + `@budget-analyst`

## 1. Obiective de economisire (`Etapa 2.1`)
- **Separare strictă de cheltuieli:** `savings_goals` și `savings_contributions` sunt tabele dedicate în Dexie (`version(7)`) și Supabase (cu RLS pe `public.is_member(household_id)`). Contribuțiile (`depunere` / `retragere`) **nu** intră în `SpendRecord`, `spendInPeriod` sau `budgetStatus`, evitând umflarea artificială a cheltuielilor lunare.
- **Model:**
  - `SavingsGoal`: `id`, `household_id`, `name`, `target_amount`, `deadline` (`ISODate | null`), `archived_at` (`ISODateTime | null`).
  - `SavingsContribution`: `id`, `household_id`, `goal_id`, `kind` (`"depunere" | "retragere"`), `amount` (> 0), `contributed_on` (`ISODate`), `note` (`string | null`).
- **UI (`/buget/`):** Secțiune dedicată „Obiective de economisire” cu progres per obiectiv, sumă economisită în luna curentă, acțiuni rapide „+ Depune” / „− Retrage” și creare/arhivare obiectiv.

## 2. Promoții, Carduri de fidelitate & Economii reale (`Etapa 2.2`)
- **Carduri de fidelitate (`loyalty_cards`):**
  - `LoyaltyCard`: `id`, `household_id`, `retailer_id`, `store_name`, `card_name`, `card_code` (cod de bare / număr membru opțional, afișabil la casă), `note`. **Fără parole, PIN-uri sau credențiale de autentificare.**
  - Gestionare și acces rapid direct din `/cumparaturi/lista/` („Carduri fidelitate”) și `/gospodarie/`.
- **Promoții structurate (`PromoRule`):**
  - `procent`: reducere procentuală (ex. `-20%`), opțional condiționată de card de fidelitate.
  - `multi_buy`: ofertă de tip `N+M` (ex. `2+1`, adică plătești 2 la fiecare 3 bucăți), cu indiciu clar dacă cantitatea din listă este sub prag.
  - `pret_fix`: preț promoțional pe unitate (`RON`).
- **Economii estimate vs. economii reale:**
  - *Pre-cumpărături* (pe lista de cumpărături): economia totală estimată din promoțiile aplicate liniilor listei.
  - *Post-bon* (în `/buget/`): economia reală cumulată în luna selectată din reducerile înregistrate (`discount_amount`) pe liniile de tranzacție.
- **Recomandare inteligentă pe magazine (`recommendRetailer`):**
  - Evaluează magazinele cu suficiente prețuri cunoscute și recomandă un magazin doar dacă economia față de alternativa următoare depășește pragul minim configurat (implicit `≥ 10 RON` sau `≥ 5%`), evitând recomandările zgomotoase pentru diferențe nesemnificative.
