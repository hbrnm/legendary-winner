-- Valul 2: Obiective de economisire (separate strict de cheltuieli),
-- carduri de fidelitate (fără parole) și promoții/reduceri pe linii.

create table public.savings_goals (
  id uuid primary key,
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80 and char_length(name) <= 80),
  target_amount numeric(12, 2) not null check (target_amount > 0),
  deadline date,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index savings_goals_household on public.savings_goals(household_id, updated_at);
create trigger touch_updated_at before insert or update on public.savings_goals
  for each row execute function public.touch_updated_at();
create trigger keep_household_id before update on public.savings_goals
  for each row execute function public.keep_household_id();

alter table public.savings_goals enable row level security;
create policy "citire" on public.savings_goals for select to authenticated using (public.is_member(household_id));
create policy "adăugare" on public.savings_goals for insert to authenticated with check (public.is_member(household_id));
create policy "modificare" on public.savings_goals for update to authenticated
  using (public.is_member(household_id)) with check (public.is_member(household_id));
revoke all on public.savings_goals from anon;
revoke delete, truncate on public.savings_goals from authenticated;
grant select, insert, update on public.savings_goals to authenticated;
alter publication supabase_realtime add table public.savings_goals;

create table public.savings_contributions (
  id uuid primary key,
  household_id uuid not null references public.households(id) on delete cascade,
  goal_id uuid not null references public.savings_goals(id) on delete cascade,
  kind text not null check (kind in ('depunere', 'retragere')),
  amount numeric(12, 2) not null check (amount > 0),
  contributed_on date not null,
  note text check (note is null or char_length(note) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index savings_contributions_household on public.savings_contributions(household_id, updated_at);
create index savings_contributions_goal on public.savings_contributions(goal_id, contributed_on);
create trigger touch_updated_at before insert or update on public.savings_contributions
  for each row execute function public.touch_updated_at();
create trigger keep_household_id before update on public.savings_contributions
  for each row execute function public.keep_household_id();

alter table public.savings_contributions enable row level security;
create policy "citire" on public.savings_contributions for select to authenticated using (public.is_member(household_id));
create policy "adăugare" on public.savings_contributions for insert to authenticated with check (public.is_member(household_id));
create policy "modificare" on public.savings_contributions for update to authenticated
  using (public.is_member(household_id)) with check (public.is_member(household_id));
revoke all on public.savings_contributions from anon;
revoke delete, truncate on public.savings_contributions from authenticated;
grant select, insert, update on public.savings_contributions to authenticated;
alter publication supabase_realtime add table public.savings_contributions;

create table public.loyalty_cards (
  id uuid primary key,
  household_id uuid not null references public.households(id) on delete cascade,
  retailer_id text references public.retailers(id) on delete set null,
  store_name text not null check (char_length(trim(store_name)) between 1 and 80 and char_length(store_name) <= 80),
  card_name text not null check (char_length(trim(card_name)) between 1 and 80 and char_length(card_name) <= 80),
  card_code text check (card_code is null or char_length(card_code) <= 80),
  note text check (note is null or char_length(note) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index loyalty_cards_household on public.loyalty_cards(household_id, updated_at);
create trigger touch_updated_at before insert or update on public.loyalty_cards
  for each row execute function public.touch_updated_at();
create trigger keep_household_id before update on public.loyalty_cards
  for each row execute function public.keep_household_id();

alter table public.loyalty_cards enable row level security;
create policy "citire" on public.loyalty_cards for select to authenticated using (public.is_member(household_id));
create policy "adăugare" on public.loyalty_cards for insert to authenticated with check (public.is_member(household_id));
create policy "modificare" on public.loyalty_cards for update to authenticated
  using (public.is_member(household_id)) with check (public.is_member(household_id));
revoke all on public.loyalty_cards from anon;
revoke delete, truncate on public.loyalty_cards from authenticated;
grant select, insert, update on public.loyalty_cards to authenticated;
alter publication supabase_realtime add table public.loyalty_cards;

-- Promoții și economii reale pe liniile de listă și de tranzacție.
alter table public.shopping_list_items
  add column if not exists promo jsonb;

alter table public.shopping_transaction_items
  add column if not exists promo jsonb,
  add column if not exists discount_amount numeric(12, 2) check (discount_amount is null or discount_amount >= 0);
