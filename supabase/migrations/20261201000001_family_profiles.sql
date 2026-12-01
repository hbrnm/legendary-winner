-- Profiluri ale membrilor gospodăriei (adulți și copii fără cont/calorii),
-- pentru alergeni, restricții alimentare și preferințe (Valul 1).
create table public.family_profiles (
  id uuid primary key,
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  name text not null check (char_length(trim(name)) between 1 and 60 and char_length(name) <= 60),
  kind text not null check (kind in ('adult', 'copil')),
  age_years integer check (age_years is null or (age_years >= 0 and age_years <= 120)),
  allergens text[] not null default '{}' check (allergens <@ array['gluten','crustacee','oua','peste','arahide','soia','lapte','fructe_coaja','telina','mustar','susan','sulfiti','lupin','moluste']),
  restrictions text[] not null default '{}',
  preferences text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index family_profiles_household on public.family_profiles(household_id, updated_at);
create trigger touch_updated_at before insert or update on public.family_profiles
  for each row execute function public.touch_updated_at();
create trigger keep_household_id before update on public.family_profiles
  for each row execute function public.keep_household_id();

alter table public.family_profiles enable row level security;
create policy "citire" on public.family_profiles for select to authenticated using (public.is_member(household_id));
create policy "adăugare" on public.family_profiles for insert to authenticated with check (public.is_member(household_id));
create policy "modificare" on public.family_profiles for update to authenticated
  using (public.is_member(household_id)) with check (public.is_member(household_id));
revoke all on public.family_profiles from anon;
revoke delete, truncate on public.family_profiles from authenticated;
grant select, insert, update on public.family_profiles to authenticated;
alter publication supabase_realtime add table public.family_profiles;
