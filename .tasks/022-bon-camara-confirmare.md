# 022 — Confirmare explicită bon → cămară (Valul 1, Etapa 1.2)

**Stare:** gata
**Ramură:** `claude/022-bon-camara-confirmare` (din `main`)

## Scop
În valul de maturizare 1, proprietarul cere: „Confirmare explicită înainte de adăugarea din bon în cămară”. Actualmente, când nu e selectată nicio listă și `add_to_pantry` e activat, produsele alimentare cu cantitate+unitate intră direct în cămară fără ca utilizatorul să poată exclude anumite produse. Trebuie adăugat un pas de confirmare în care utilizatorul revizează fiecare produs care merge în cămară și poate să-l bifeze/dezbifeze.

## În afara scopului
- Compararea bon vs listă (există deja: `reconcileReceiptWithList` + UI în `receipt-capture.tsx`)
- Istoricul mișcării (există deja: `recordInventoryMovement` + sheet în `camara/page.tsx`)
- Ștergerea automată a produselor expirată (nu există, nu se adaugă aici)

## Etape
| # | Etapa | Stare | Commit |
|---|-------|-------|--------|
| 1 | Pas de confirmare cămară în `receipt-capture.tsx` (produse alimentare cu cantitate+unitate, bifează/dezbifează) | gata | 8b5fe15 |
| 2 | Doar produsele confirmate intră în cămară (`addPurchaseToPantry`); cele dezbifate rămân în istoric fără cantitate în cămară | gata | 8b5fe15 |
| 3 | Test e2e: bon fără listă → confirmare cămară → doar produsele bificate sunt în cămară | gata | 8b5fe15 |
| 4 | `npm test`, `npm run build`, `npx playwright test` verde | gata | 8b5fe15 |

## Rezumat pe etape
### Etapa 1 (done)
Adăugare pas `confirma_camara` (Sheet) după `verifica` în `receipt-capture.tsx`, afișat doar când `!listId` și există produse alimentare cu cantitate+unitate. Fiecare produs are checkbox (default bifat). Dezbifarea setează `quantity`/`unit` pe null, astfel `applyReceipt` nu îl mai adaugă în cămară.

## Cum verific la final
- Build curat ✅, typecheck curat ✅, lint curat ✅
- `npm test` 986/986 ✅
- `npx playwright test` 117/117 ✅ (inclusiv `e2e/bonuri.spec.ts` actualizat)

## Următorul pas
Commit + push în `main`.
