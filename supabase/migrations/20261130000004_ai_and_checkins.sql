-- Karori, stage 5: a daily cap on AI requests, and the weekly "adaptive targets" check-ins.

-- ───────────────────────────── AI usage ─────────────────────────────
alter table public.profiles add column ai_daily_cap integer not null default 40 check (ai_daily_cap between 0 and 500);

create table public.ai_usage (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day date not null,
  count integer not null default 0 check (count >= 0),
  primary key (user_id, day)
);
alter table public.ai_usage enable row level security;
create policy "own ai usage" on public.ai_usage for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.ai_usage from anon;
grant select, insert, update on public.ai_usage to authenticated;

-- Counts one AI request for today (in my timezone) and returns how many are left.
-- Over the daily cap it stops with an error and counts nothing.
create function public.use_ai_request()
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_tz text;
  v_cap integer;
  v_day date;
  v_count integer;
begin
  if auth.uid() is null then
    raise exception 'Not signed in.' using errcode = '28000';
  end if;
  select p.timezone, p.ai_daily_cap into v_tz, v_cap from public.profiles p where p.user_id = auth.uid();
  v_cap := coalesce(v_cap, 40);
  begin
    v_day := (now() at time zone coalesce(v_tz, 'UTC'))::date;
  exception when others then
    v_day := (now() at time zone 'UTC')::date;
  end;
  insert into public.ai_usage (day, count) values (v_day, 1)
  on conflict (user_id, day) do update set count = public.ai_usage.count + 1
  returning count into v_count;
  if v_count > v_cap then
    raise exception 'You''ve used today''s % AI requests.', v_cap using errcode = 'P0001', hint = 'ai_daily_cap';
  end if;
  return v_cap - v_count;
end;
$$;
revoke all on function public.use_ai_request() from public, anon;
grant execute on function public.use_ai_request() to authenticated;

-- ─────────────────────────── weekly check-ins ───────────────────────────
-- One per week (Monday): what the estimate said, and whether I applied it.
create table public.tdee_estimates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1),
  est_tdee integer not null check (est_tdee between 800 and 8000),
  formula_tdee integer check (formula_tdee between 800 and 8000),
  suggested_kcal integer not null check (suggested_kcal between 800 and 6000),
  data_days integer not null check (data_days between 0 and 60),
  decision text not null default 'pending' check (decision in ('pending', 'applied', 'kept')),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, week_start)
);
alter table public.tdee_estimates enable row level security;
create policy "own estimates" on public.tdee_estimates for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.tdee_estimates from anon;
grant select, insert, update, delete on public.tdee_estimates to authenticated;
create index tdee_estimates_user_idx on public.tdee_estimates (user_id, week_start);
