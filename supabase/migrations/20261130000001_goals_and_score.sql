-- Karori, stage 2: profile, goals, weigh-ins, "day complete", and daily totals for the weekly score.
-- Same rule as before: every row belongs to one user and Row Level Security keeps it private.

-- ───────────────────────────── profile ─────────────────────────────
create table public.profiles (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  sex text check (sex in ('female', 'male')),
  birthdate date check (birthdate between '1900-01-01' and now()::date),
  height_cm numeric check (height_cm between 100 and 250),
  activity_level text check (activity_level in ('sedentary', 'light', 'moderate', 'active', 'very_active')),
  country_code text check (country_code ~ '^[A-Z]{2}$'),
  timezone text check (char_length(timezone) <= 64),
  step_goal integer not null default 10000 check (step_goal between 0 and 100000),
  onboarded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_touch_updated_at
before update on public.profiles
for each row execute function public.touch_updated_at();

-- ───────────────────────────── goal history ─────────────────────────────
-- Targets change over time; each day uses the targets in effect on that day.
-- One row per day at most (changing goals twice in a day keeps the latest).
create table public.goal_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  effective_from date not null,
  goal_type text not null check (goal_type in ('cut', 'maintain', 'bulk')),
  rate_kg_per_week numeric not null default 0 check (rate_kg_per_week between -2 and 2),
  kcal integer not null check (kcal between 800 and 6000),
  protein_g integer not null check (protein_g between 0 and 500),
  carbs_g integer not null check (carbs_g between 0 and 1000),
  fat_g integer not null check (fat_g between 0 and 400),
  source text not null default 'formula' check (source in ('formula', 'manual', 'adaptive')),
  created_at timestamptz not null default now(),
  unique (user_id, effective_from)
);

-- ───────────────────────────── weigh-ins ─────────────────────────────
-- One weight per day (a newer weigh-in on the same day replaces it). Stage 3 adds the trend chart.
create table public.weigh_ins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  measured_on date not null,
  weight_kg numeric not null check (weight_kg between 20 and 400),
  source text not null default 'manual' check (source in ('manual', 'shortcut', 'onboarding')),
  created_at timestamptz not null default now(),
  unique (user_id, measured_on)
);

-- ───────────────────────────── day complete ─────────────────────────────
-- Only set when I mark a day explicitly. Past days with food count as complete unless
-- I mark them incomplete; today counts once I mark it complete.
create table public.day_status (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  log_date date not null,
  status text not null check (status in ('complete', 'incomplete')),
  updated_at timestamptz not null default now(),
  primary key (user_id, log_date)
);

-- ───────────────────────────── daily totals ─────────────────────────────
-- What I ate per day, added up by the database (used for the weekly score and history).
-- security_invoker: the view runs with MY permissions, so Row Level Security still applies.
create view public.daily_totals
with (security_invoker = true)
as
select
  user_id,
  log_date,
  count(*)::integer as entries,
  coalesce(sum(kcal), 0)::numeric as kcal,
  coalesce(sum(protein_g), 0)::numeric as protein_g,
  coalesce(sum(carbs_g), 0)::numeric as carbs_g,
  coalesce(sum(fat_g), 0)::numeric as fat_g
from public.log_entries
group by user_id, log_date;

-- ───────────────────────────── security ─────────────────────────────
alter table public.profiles enable row level security;
alter table public.goal_history enable row level security;
alter table public.weigh_ins enable row level security;
alter table public.day_status enable row level security;

create policy "own profile" on public.profiles for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own goals" on public.goal_history for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own weigh-ins" on public.weigh_ins for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own day status" on public.day_status for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.profiles, public.goal_history, public.weigh_ins, public.day_status, public.daily_totals from anon;
grant select, insert, update, delete on public.profiles, public.goal_history, public.weigh_ins, public.day_status to authenticated;
grant select on public.daily_totals to authenticated;

create index goal_history_user_idx on public.goal_history (user_id, effective_from);
create index weigh_ins_user_idx on public.weigh_ins (user_id, measured_on);
