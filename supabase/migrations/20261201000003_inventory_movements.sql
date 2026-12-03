-- Etapa 1.2: Istoric mișcări în cămară (InventoryMovement).

create table public.inventory_movements (
  id uuid primary key,
  household_id uuid not null references public.households(id) on delete cascade,
  pantry_item_id uuid references public.pantry_items(id) on delete set null,
  product_id text references public.products(id) on delete set null,
  item_name text not null check (char_length(trim(item_name)) between 1 and 120 and char_length(item_name) <= 120),
  kind text not null check (kind in ('adaugare', 'bon', 'cumparaturi', 'gatit', 'ajustare', 'stergere', 'restaurare')),
  delta_quantity numeric(12, 3) not null,
  unit text not null check (unit in ('buc', 'kg', 'g', 'l', 'ml', 'lingura', 'lingurita', 'cana', 'legatura')),
  note text check (note is null or char_length(note) <= 200),
  occurred_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index inventory_movements_household on public.inventory_movements(household_id, occurred_at desc);
create index inventory_movements_pantry_item on public.inventory_movements(pantry_item_id);
create trigger touch_updated_at before insert or update on public.inventory_movements
  for each row execute function public.touch_updated_at();
create trigger keep_household_id before update on public.inventory_movements
  for each row execute function public.keep_household_id();

alter table public.inventory_movements enable row level security;
create policy "citire" on public.inventory_movements for select to authenticated using (public.is_member(household_id));
create policy "adăugare" on public.inventory_movements for insert to authenticated with check (public.is_member(household_id));
create policy "modificare" on public.inventory_movements for update to authenticated
  using (public.is_member(household_id)) with check (public.is_member(household_id));
revoke all on public.inventory_movements from anon;
revoke delete, truncate on public.inventory_movements from authenticated;
grant select, insert, update on public.inventory_movements to authenticated;
alter publication supabase_realtime add table public.inventory_movements;
