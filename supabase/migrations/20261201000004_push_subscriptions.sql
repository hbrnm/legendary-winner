-- Valul 3 (Etapa 3.2): Abonamente Web Push (VAPID) pentru alerte de expirare și buget.

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  notify_expiry boolean not null default true,
  notify_budget boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, endpoint)
);
create index push_subscriptions_household on public.push_subscriptions(household_id);
create trigger touch_updated_at before insert or update on public.push_subscriptions
  for each row execute function public.touch_updated_at();

alter table public.push_subscriptions enable row level security;
create policy "citire proprie" on public.push_subscriptions for select to authenticated
  using (auth.uid() = user_id and public.is_member(household_id));
create policy "adaugare proprie" on public.push_subscriptions for insert to authenticated
  with check (auth.uid() = user_id and public.is_member(household_id));
create policy "modificare proprie" on public.push_subscriptions for update to authenticated
  using (auth.uid() = user_id and public.is_member(household_id))
  with check (auth.uid() = user_id and public.is_member(household_id));
create policy "stergere proprie" on public.push_subscriptions for delete to authenticated
  using (auth.uid() = user_id);
revoke all on public.push_subscriptions from anon;
grant select, insert, update, delete on public.push_subscriptions to authenticated;
