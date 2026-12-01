# Design Valul 1 — Profiluri familie & Alergeni

**Data:** 2026-12-01  
**Skill-uri și roluri:** `@brainstorming`, `@chef-head-cook`, `@dietitian-nutritionist`

---

## 1. Rezumat de înțelegere
- **Scop:** Profiluri pe gospodărie (adulți și copii administrați de adulți, fără cont și fără jurnal caloric pentru copii) cu alergeni (14 alergeni UE), restricții și preferințe, plus verificare și avertizare în **Rețete**, **Cumpărături** și **Cămară**.
- **Regulă de siguranță:** 3 stări clare când există cel puțin un alergen configurat în familie: `Alergen identificat` (membru + alergen), `Neverificat` (produs/ingredient fără date de alergeni în catalog — lipsa datelor nu înseamnă siguranță), `Compatibil` (toate datele disponibile fără alergen, cu notă de verificare a etichetei fizice). Fără blocare dură la cumpărare/adăugare.
- **Locație & Persistență:** Administrare în `/gospodarie/`, stocare offline-first în Dexie (`outbox`) și sincronizare Supabase (`family_profiles` cu RLS pe `household_id` și `deleted_at`).

## 2. Jurnal de decizii
1. **Model profiluri:** `family_profiles` pentru adulți și copii (administrate de adulți, fără cont și fără urmărire calorică/greutate pentru minori).
2. **Stări de siguranță:** 3 stări cu avertizare (fără blocare dură), zero zgomot vizual pentru familiile fără alergeni.
3. **Arhitectură:** Tabel dedicat `family_profiles` (Dexie + Supabase + Sync) + motor pur `src/lib/domain/allergens.ts`.

## 3. Specificație tehnică
- **Tabel `family_profiles`:** `id`, `household_id`, `user_id` (`null` pentru copii), `name`, `kind` (`"adult" | "copil"`), `age_years` (`null | 0..120`), `allergens` (`Allergen[]`), `restrictions` (`string[]`), `preferences` (`string[]`), `created_at`, `updated_at`, `deleted_at`.
- **Motor pur (`src/lib/domain/allergens.ts`):** `evaluateProductAllergens(product, profiles)` și `evaluateRecipeAllergens(ingredients, products, profiles)` returnând `status: "fara_restrictii" | "alergen" | "neverificat" | "compatibil"`.
- **UI:** Secțiune „Membrii familiei & Alergii” în `/gospodarie/`; avertizări și filtru în `/retete/` și `/retete/reteta/`; badge-uri de avertizare în `/cumparaturi/lista/` și `/camara/`.
