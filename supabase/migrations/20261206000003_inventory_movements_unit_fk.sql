-- Păstrează unitățile mișcărilor aliniate cu catalogul public de unități.
-- Cămara acceptă și pachete, borcane, pungi etc.; istoricul trebuie să le accepte la fel.
alter table public.inventory_movements
  drop constraint if exists inventory_movements_unit_check;

alter table public.inventory_movements
  drop constraint if exists inventory_movements_unit_fkey;

alter table public.inventory_movements
  add constraint inventory_movements_unit_fkey
  foreign key (unit) references public.units(code)
  on update cascade
  on delete restrict;
