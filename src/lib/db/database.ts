import Dexie, { type DBCore, type Middleware, type Table } from "dexie";
import { createPrivateDataMiddleware, privateDataShouldEncrypt } from "@/lib/security/private-data-middleware";
import type {
  Brand,
  Budget,
  FamilyProfile,
  FavoriteRecipe,
  HouseholdSettings,
  InventoryMovement,
  LoyaltyCard,
  MealPlanItem,
  ManualExpense,
  PantryItem,
  PantryLocation,
  Product,
  ProductAlias,
  ProductCategory,
  ProductPrice,
  ProductRetailerMapping,
  ProductVariant,
  ReceiptAlias,
  Recipe,
  RecipeIngredient,
  RecipePhoto,
  RecipeStep,
  Retailer,
  SavingsContribution,
  SavingsGoal,
  ShoppingList,
  ShoppingListItem,
  ShoppingTransaction,
  ShoppingTransactionItem,
  SyncedRow,
} from "@/lib/domain/types";

/** Tabelele sincronizate cu Supabase, cu tipul rândurilor lor. */
export interface SyncedTables {
  product_categories: ProductCategory;
  brands: Brand;
  products: Product;
  product_variants: ProductVariant;
  product_aliases: ProductAlias;
  retailers: Retailer;
  product_retailer_mappings: ProductRetailerMapping;
  pantry_locations: PantryLocation;
  recipes: Recipe;
  recipe_ingredients: RecipeIngredient;
  recipe_steps: RecipeStep;
  recipe_photos: RecipePhoto;
  household_settings: HouseholdSettings;
  shopping_lists: ShoppingList;
  shopping_list_items: ShoppingListItem;
  shopping_transactions: ShoppingTransaction;
  shopping_transaction_items: ShoppingTransactionItem;
  product_prices: ProductPrice;
  receipt_aliases: ReceiptAlias;
  favorite_recipes: FavoriteRecipe;
  meal_plan_items: MealPlanItem;
  pantry_items: PantryItem;
  budgets: Budget;
  manual_expenses: ManualExpense;
  family_profiles: FamilyProfile;
  savings_goals: SavingsGoal;
  savings_contributions: SavingsContribution;
  loyalty_cards: LoyaltyCard;
  inventory_movements: InventoryMovement;
}

export type TableName = keyof SyncedTables;

/**
 * Ordinea contează: la trimiterea către server, părinții (liste, rețete,
 * tranzacții) ajung înaintea copiilor; la tragere, la fel.
 */
export const SYNCED_TABLES: TableName[] = [
  "product_categories",
  "brands",
  "retailers",
  "products",
  "product_variants",
  "product_aliases",
  "product_retailer_mappings",
  "pantry_locations",
  "recipes",
  "recipe_ingredients",
  "recipe_steps",
  "recipe_photos",
  "household_settings",
  "shopping_lists",
  "shopping_list_items",
  "shopping_transactions",
  "shopping_transaction_items",
  "product_prices",
  "receipt_aliases",
  "favorite_recipes",
  "meal_plan_items",
  "pantry_items",
  "budgets",
  "manual_expenses",
  "family_profiles",
  "savings_goals",
  "savings_contributions",
  "loyalty_cards",
  "inventory_movements",
];

/** Tabele cu date de catalog (pot avea household_id NULL). */
export const CATALOG_TABLES = new Set<TableName>([
  "product_categories",
  "brands",
  "retailers",
  "products",
  "product_variants",
  "product_aliases",
  "product_retailer_mappings",
  "pantry_locations",
  "recipes",
  "recipe_ingredients",
  "recipe_steps",
]);

export interface RowWrite {
  table: TableName;
  row_id: string;
  /** insert = rândul complet; update = doar câmpurile schimbate. */
  op: "insert" | "update";
  payload: Record<string, unknown>;
}

export interface CheckoutWrite {
  attemptId: string;
  householdId: string;
  listId: string;
  cycle: number;
  writes: RowWrite[];
}

export interface OutboxEntry extends RowWrite {
  seq?: number;
  checkout?: CheckoutWrite;
  created_at: string;
  attempts: number;
}

export interface SyncError {
  id?: number;
  table: TableName;
  row_id: string;
  op: "insert" | "update";
  message: string;
  at: string;
}

/**
 * Tabele adăugate după prima publicare: pot lipsi pe server până se aplică
 * migrația lor pe producție. Tragerea le sare atunci, fără eroare.
 */
export const OPTIONAL_TABLES = new Set<TableName>([
  "recipe_photos",
  "product_variants",
  "receipt_aliases",
  "manual_expenses",
  "family_profiles",
  "savings_goals",
  "savings_contributions",
  "loyalty_cards",
  "inventory_movements",
]);

/**
 * Fișierul unei fotografii a gospodăriei, ținut local până ajunge în
 * Storage (apoi trece în cache); în modul demonstrativ rămâne aici.
 * Rândul `recipe_photos` nu pleacă spre server înaintea fișierului.
 */
export interface PhotoFile {
  photo_id: string;
  storage_path: string;
  content_type: "image/webp" | "image/jpeg";
  /** ArrayBuffer, nu Blob: Safari pe iPhone a avut probleme cu Blob în IndexedDB. */
  data: ArrayBuffer;
  created_at: string;
  attempts: number;
}

/** Un fișier de șters din Storage după ce ștergerea logică a rândului a ajuns pe server. */
export interface PhotoRemoval {
  storage_path: string;
  photo_id: string;
  created_at: string;
}

export interface MetaEntry {
  key: string;
  value: unknown;
}

// Zona Dexie de la încărcarea modulului: cea globală, în afara oricărei liveQuery.
type Zone = { subscr?: unknown };
const zones = Dexie.Promise as unknown as { PSD: Zone; usePSD: <R>(zone: Zone, fn: () => R) => R };
const ROOT_ZONE = zones.PSD;

/**
 * Când un ecran se recitește (liveQuery) în timp ce altceva scrie (o acțiune,
 * sincronizarea), Dexie poate „scurge” zona citirii peste un `await` nativ, iar
 * scrierea e refuzată cu „Readwrite transaction in liveQuery context” (ex.
 * „Finalizează” oprit la jumătate, sincronizarea blocată). Aplicația nu scrie
 * niciodată din interiorul unei liveQuery, deci tranzacțiile de scriere se
 * deschid mereu din zona globală.
 */
const writesOutsideLiveQuery: Middleware<DBCore> = {
  stack: "dbcore",
  name: "scrieri-in-afara-liveQuery",
  create: (down) => ({
    ...down,
    transaction: (stores, mode, options) =>
      mode === "readwrite" && zones.PSD.subscr ? zones.usePSD(ROOT_ZONE, () => down.transaction(stores, mode, options)) : down.transaction(stores, mode, options),
  }),
};

export class CamaraDB extends Dexie {
  privateEncryptionKey: CryptoKey | null = null;
  privateEncryptionEnabled = true;

  setPrivateEncryptionKey(key: CryptoKey | null): void {
    this.privateEncryptionKey = key;
  }

  setPrivateEncryptionEnabled(enabled: boolean): void {
    this.privateEncryptionEnabled = enabled;
  }
  product_categories!: Table<ProductCategory, string>;
  brands!: Table<Brand, string>;
  products!: Table<Product, string>;
  product_variants!: Table<ProductVariant, string>;
  product_aliases!: Table<ProductAlias, string>;
  retailers!: Table<Retailer, string>;
  product_retailer_mappings!: Table<ProductRetailerMapping, string>;
  pantry_locations!: Table<PantryLocation, string>;
  recipes!: Table<Recipe, string>;
  recipe_ingredients!: Table<RecipeIngredient, string>;
  recipe_steps!: Table<RecipeStep, string>;
  recipe_photos!: Table<RecipePhoto, string>;
  household_settings!: Table<HouseholdSettings, string>;
  shopping_lists!: Table<ShoppingList, string>;
  shopping_list_items!: Table<ShoppingListItem, string>;
  shopping_transactions!: Table<ShoppingTransaction, string>;
  shopping_transaction_items!: Table<ShoppingTransactionItem, string>;
  product_prices!: Table<ProductPrice, string>;
  receipt_aliases!: Table<ReceiptAlias, string>;
  favorite_recipes!: Table<FavoriteRecipe, string>;
  meal_plan_items!: Table<MealPlanItem, string>;
  pantry_items!: Table<PantryItem, string>;
  budgets!: Table<Budget, string>;
  manual_expenses!: Table<ManualExpense, string>;
  family_profiles!: Table<FamilyProfile, string>;
  savings_goals!: Table<SavingsGoal, string>;
  savings_contributions!: Table<SavingsContribution, string>;
  loyalty_cards!: Table<LoyaltyCard, string>;
  inventory_movements!: Table<InventoryMovement, string>;
  outbox!: Table<OutboxEntry, number>;
  sync_errors!: Table<SyncError, number>;
  meta!: Table<MetaEntry, string>;
  photo_uploads!: Table<PhotoFile, string>;
  photo_removals!: Table<PhotoRemoval, string>;

  constructor(name: string, enablePrivateEncryption = name === "camara-private") {
    super(name);
    this.use(writesOutsideLiveQuery);
    if (enablePrivateEncryption) {
      this.use(createPrivateDataMiddleware({ databaseName: name, getKey: () => this.privateEncryptionKey, shouldEncrypt: (table, row) => this.privateEncryptionEnabled && privateDataShouldEncrypt(table, row) }));
    }
    this.version(1).stores({
      product_categories: "&id, household_id",
      brands: "&id, household_id",
      products: "&id, household_id, category_id",
      product_aliases: "&id, household_id, product_id",
      retailers: "&id, household_id",
      product_retailer_mappings: "&id, household_id, product_id",
      pantry_locations: "&id, household_id",
      recipes: "&id, household_id",
      recipe_ingredients: "&id, household_id, recipe_id, product_id",
      recipe_steps: "&id, household_id, recipe_id",
      household_settings: "&id, household_id",
      shopping_lists: "&id, household_id",
      shopping_list_items: "&id, household_id, list_id",
      shopping_transactions: "&id, household_id, list_id",
      shopping_transaction_items: "&id, household_id, transaction_id",
      product_prices: "&id, household_id, product_id",
      favorite_recipes: "&id, household_id, recipe_id",
      meal_plan_items: "&id, household_id, date",
      pantry_items: "&id, household_id, product_id",
      budgets: "&id, household_id",
      outbox: "++seq, [table+row_id]",
      sync_errors: "++id",
      meta: "&key",
    });
    // Fotografiile gospodăriei (.tasks/008, etapa 4); tabelele vechi rămân neschimbate.
    this.version(2).stores({
      recipe_photos: "&id, household_id, recipe_id",
      photo_uploads: "&photo_id",
      photo_removals: "&storage_path",
    });
    // Variantele comerciale (.tasks/007, etapa 3).
    this.version(3).stores({
      product_variants: "&id, household_id, product_id",
    });
    // Potrivirile învățate de pe bonuri (.tasks/005, etapa 3).
    this.version(4).stores({
      receipt_aliases: "&id, household_id",
    });
    this.version(5).stores({
      manual_expenses: "&id, household_id, spent_on",
    });
    this.version(6).stores({
      family_profiles: "&id, household_id, kind",
    });
    this.version(7).stores({
      savings_goals: "&id, household_id",
      savings_contributions: "&id, household_id, goal_id, contributed_on",
      loyalty_cards: "&id, household_id, retailer_id",
    });
    this.version(8).stores({
      inventory_movements: "&id, household_id, pantry_item_id, occurred_at",
    });
  }

  table_<T extends TableName>(name: T): Table<SyncedTables[T], string> {
    return this.table(name) as unknown as Table<SyncedTables[T], string>;
  }
}

export type AnyRow = SyncedRow & Record<string, unknown>;

export async function getMeta<T>(db: CamaraDB, key: string): Promise<T | undefined> {
  return (await db.meta.get(key))?.value as T | undefined;
}

export async function setMeta(db: CamaraDB, key: string, value: unknown): Promise<void> {
  await db.meta.put({ key, value });
}

/**
 * Șterge cursorii de pull (`cursor:<tabel>`) din meta pentru a forța descărcarea completă
 * a istoricului din cloud (ex. când utilizatorul primește acces la o gospodărie nouă - F02).
 */
export async function resetPullCursors(db: CamaraDB): Promise<void> {
  const keys = SYNCED_TABLES.map((t) => `cursor:${t}`);
  await db.meta.bulkDelete(keys);
}

/**
 * Curăță toate datele locale aparținând unei gospodării revocate (F03).
 * Șterge rândurile din toate tabelele sincronizate unde household_id === householdId,
 * precum și operațiunile nesincronizate din outbox.
 */
export async function purgeHouseholdData(db: CamaraDB, householdId: string): Promise<void> {
  await db.transaction("rw", [...SYNCED_TABLES.map((t) => db.table(t)), db.outbox], async () => {
    for (const table of SYNCED_TABLES) {
      await db.table(table).where("household_id").equals(householdId).delete();
    }
    const outboxRows = await db.outbox.toArray();
    const toDelete = outboxRows
      .filter((e) => (e.payload as { household_id?: unknown })?.household_id === householdId)
      .map((e) => e.seq!)
      .filter((seq) => typeof seq === "number");
    if (toDelete.length > 0) {
      await db.outbox.bulkDelete(toDelete);
    }
  });
}
