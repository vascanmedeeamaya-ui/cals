-- Karori, stage 1: food logging.
--
-- Every table belongs to one user (user_id) and is protected by Row Level Security:
-- a signed-in user can only ever see or change their own rows.

-- ───────────────────────────── meal slots ─────────────────────────────
create table public.meal_slots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create index meal_slots_user_idx on public.meal_slots (user_id, sort_order);

-- Creates Breakfast / Lunch / Dinner / Snacks the first time, then returns my meals.
create or replace function public.ensure_meal_slots()
returns setof public.meal_slots
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  if not exists (select 1 from public.meal_slots where user_id = auth.uid()) then
    insert into public.meal_slots (user_id, name, sort_order)
    values (auth.uid(), 'Breakfast', 0), (auth.uid(), 'Lunch', 1), (auth.uid(), 'Dinner', 2), (auth.uid(), 'Snacks', 3);
  end if;
  return query select * from public.meal_slots where user_id = auth.uid() order by sort_order, created_at;
end;
$$;

-- ───────────────────────────── foods ─────────────────────────────
-- My own foods plus every Open Food Facts / USDA food I've used (cached, so
-- re-logging is instant and works offline). Nutrients are per 100 g (or 100 ml).
create table public.foods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  source text not null check (source in ('off', 'usda', 'custom', 'ai')),
  external_id text,
  barcode text,
  name text not null check (char_length(name) between 1 and 200),
  brand text,
  image_url text,
  basis text not null default 'g' check (basis in ('g', 'ml')),
  kcal_100 numeric not null check (kcal_100 >= 0),
  protein_100 numeric not null default 0 check (protein_100 >= 0),
  carbs_100 numeric not null default 0 check (carbs_100 >= 0),
  fat_100 numeric not null default 0 check (fat_100 >= 0),
  fiber_100 numeric check (fiber_100 >= 0),
  sugar_100 numeric check (sugar_100 >= 0),
  satfat_100 numeric check (satfat_100 >= 0),
  sodium_mg_100 numeric check (sodium_mg_100 >= 0),
  serving_g numeric check (serving_g > 0),
  serving_label text,
  portions jsonb not null default '[]'::jsonb,
  is_favorite boolean not null default false,
  use_count integer not null default 0,
  last_used_at timestamptz,
  last_amount numeric,
  last_unit text,
  copied_from_id uuid references public.foods (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- One cached copy per Open Food Facts / USDA food.
create unique index foods_user_external_uidx on public.foods (user_id, source, external_id)
  where external_id is not null and source in ('off', 'usda');
create index foods_user_barcode_idx on public.foods (user_id, barcode) where barcode is not null;
create index foods_user_recent_idx on public.foods (user_id, last_used_at desc nulls last);
create index foods_user_favorite_idx on public.foods (user_id) where is_favorite;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger foods_touch_updated_at
before update on public.foods
for each row execute function public.touch_updated_at();

-- ───────────────────────────── log entries ─────────────────────────────
-- What I ate. Each entry keeps a snapshot of the nutrients at the moment I logged it,
-- so editing a food later never changes my history. The id is created by the app,
-- so saving the same entry twice (e.g. after a flaky connection) is harmless.
create table public.log_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  log_date date not null,
  meal_slot_id uuid references public.meal_slots (id) on delete set null,
  food_id uuid references public.foods (id) on delete set null,
  name text not null check (char_length(name) between 1 and 200),
  brand text,
  amount numeric not null check (amount > 0),
  unit text not null check (char_length(unit) between 1 and 60),
  grams numeric check (grams >= 0),
  kcal numeric not null check (kcal >= 0),
  protein_g numeric not null default 0 check (protein_g >= 0),
  carbs_g numeric not null default 0 check (carbs_g >= 0),
  fat_g numeric not null default 0 check (fat_g >= 0),
  fiber_g numeric check (fiber_g >= 0),
  sugar_g numeric check (sugar_g >= 0),
  satfat_g numeric check (satfat_g >= 0),
  sodium_mg numeric check (sodium_mg >= 0),
  source text not null check (source in ('search', 'barcode', 'quick', 'recent', 'favorite', 'custom', 'copy', 'saved_meal', 'ai_photo', 'ai_text')),
  is_ai_estimate boolean not null default false,
  created_at timestamptz not null default now()
);
create index log_entries_user_date_idx on public.log_entries (user_id, log_date);

-- Logging a food bumps it up my "Recent" list and remembers the amount I used.
create or replace function public.log_entries_bump_food()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.food_id is not null then
    update public.foods
       set use_count = use_count + 1,
           last_used_at = now(),
           last_amount = new.amount,
           last_unit = new.unit
     where id = new.food_id
       and user_id = new.user_id;
  end if;
  return new;
end;
$$;

create trigger log_entries_bump_food
after insert on public.log_entries
for each row execute function public.log_entries_bump_food();

-- ───────────────────────────── saved meals ─────────────────────────────
-- "My usual breakfast": several items logged together in one tap.
create table public.saved_meals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  created_at timestamptz not null default now()
);
create index saved_meals_user_idx on public.saved_meals (user_id);

create table public.saved_meal_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  saved_meal_id uuid not null references public.saved_meals (id) on delete cascade,
  food_id uuid references public.foods (id) on delete set null,
  sort_order integer not null default 0,
  name text not null,
  brand text,
  amount numeric not null check (amount > 0),
  unit text not null,
  grams numeric check (grams >= 0),
  kcal numeric not null check (kcal >= 0),
  protein_g numeric not null default 0,
  carbs_g numeric not null default 0,
  fat_g numeric not null default 0,
  fiber_g numeric,
  sugar_g numeric,
  satfat_g numeric,
  sodium_mg numeric
);
create index saved_meal_items_meal_idx on public.saved_meal_items (saved_meal_id, sort_order);
create index saved_meal_items_user_idx on public.saved_meal_items (user_id);

-- ───────────────────────────── security ─────────────────────────────
alter table public.meal_slots enable row level security;
alter table public.foods enable row level security;
alter table public.log_entries enable row level security;
alter table public.saved_meals enable row level security;
alter table public.saved_meal_items enable row level security;

create policy "own meal slots" on public.meal_slots for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own foods" on public.foods for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own log entries" on public.log_entries for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own saved meals" on public.saved_meals for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own saved meal items" on public.saved_meal_items for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Only signed-in users may touch these tables (never anonymous visitors).
revoke all on public.meal_slots, public.foods, public.log_entries, public.saved_meals, public.saved_meal_items from anon;
grant select, insert, update, delete on public.meal_slots, public.foods, public.log_entries, public.saved_meals, public.saved_meal_items to authenticated;
revoke execute on function public.ensure_meal_slots() from public, anon;
grant execute on function public.ensure_meal_slots() to authenticated;
