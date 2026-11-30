-- Stage 3: daily steps, personal tokens for the iPhone Shortcut, and the two functions
-- the Shortcut's endpoints call (/api/ingest/steps and /api/ingest/weight).
--
-- How the Shortcut gets in without a password: the app makes a long random token, shows
-- it once, and stores only its SHA-256 hash here. The ingest functions run with extra
-- rights (security definer) but only ever write to the account whose token matches, so
-- the server needs no secret key of its own.

-- ─────────────────────────────── steps ───────────────────────────────
create table public.steps_daily (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day date not null,
  steps integer not null check (steps between 0 and 200000),
  source text not null default 'manual' check (source in ('manual', 'shortcut')),
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);

-- ─────────────────────────── Shortcut tokens ───────────────────────────
create table public.api_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  hint text not null check (char_length(hint) between 1 and 8), -- the last few characters, to recognise it
  label text not null default 'iPhone Shortcut' check (char_length(label) between 1 and 60),
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
create index api_tokens_user_idx on public.api_tokens (user_id);

-- ───────────────────────────── security ─────────────────────────────
alter table public.steps_daily enable row level security;
alter table public.api_tokens enable row level security;

create policy "own steps" on public.steps_daily for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own tokens" on public.api_tokens for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.steps_daily, public.api_tokens from anon, authenticated;
grant select, insert, update, delete on public.steps_daily to authenticated;
-- The hash can be written once but never read back or changed from the app.
grant select (id, user_id, hint, label, created_at, last_used_at, revoked_at) on public.api_tokens to authenticated;
grant insert (token_hash, hint, label) on public.api_tokens to authenticated;
grant update (label, revoked_at) on public.api_tokens to authenticated;
grant delete on public.api_tokens to authenticated;

-- ─────────────────────────── ingest functions ───────────────────────────
-- Shared by both: finds the token's account (or stops), notes when it was used, and
-- works out "today" in that person's timezone (for entries sent without a date).
create function public.karori_token_owner(p_token text, out owner uuid, out today date)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hash text := encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex');
  v_tz text;
begin
  update public.api_tokens set last_used_at = now()
   where token_hash = v_hash and revoked_at is null
  returning user_id into owner;
  if owner is null then
    raise exception 'This token is not valid (it may have been revoked).' using errcode = '28000';
  end if;
  select p.timezone into v_tz from public.profiles p where p.user_id = owner;
  begin
    today := (now() at time zone coalesce(v_tz, 'UTC'))::date;
  exception when others then
    today := (now() at time zone 'UTC')::date;
  end;
end;
$$;
revoke all on function public.karori_token_owner(text) from public, anon, authenticated;

-- Each entry: {"date": "YYYY-MM-DD" or null for today, "steps": 8421}. Returns how many days were saved.
create function public.ingest_steps(p_token text, p_days jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
  v_today date;
  v_item jsonb;
  v_day date;
  v_saved integer := 0;
begin
  select o.owner, o.today into v_owner, v_today from public.karori_token_owner(p_token) o;
  if coalesce(jsonb_typeof(p_days), '') <> 'array' or jsonb_array_length(case when jsonb_typeof(p_days) = 'array' then p_days else '[]' end) not between 1 and 62 then
    raise exception 'Send between 1 and 62 days at a time.' using errcode = '22023';
  end if;
  for v_item in select * from jsonb_array_elements(p_days) loop
    v_day := coalesce(nullif(v_item ->> 'date', '')::date, v_today);
    if v_day > v_today + 1 or v_day < v_today - 400 then
      raise exception 'The date % is out of range.', v_day using errcode = '22023';
    end if;
    insert into public.steps_daily (user_id, day, steps, source, updated_at)
    values (v_owner, v_day, round((v_item ->> 'steps')::numeric)::integer, 'shortcut', now())
    on conflict (user_id, day) do update set steps = excluded.steps, source = 'shortcut', updated_at = now();
    v_saved := v_saved + 1;
  end loop;
  return v_saved;
end;
$$;

-- Each entry: {"date": "YYYY-MM-DD" or null for today, "kg": 72.4}. Returns how many were saved.
create function public.ingest_weight(p_token text, p_entries jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
  v_today date;
  v_item jsonb;
  v_day date;
  v_saved integer := 0;
begin
  select o.owner, o.today into v_owner, v_today from public.karori_token_owner(p_token) o;
  if coalesce(jsonb_typeof(p_entries), '') <> 'array' or jsonb_array_length(case when jsonb_typeof(p_entries) = 'array' then p_entries else '[]' end) not between 1 and 62 then
    raise exception 'Send between 1 and 62 weigh-ins at a time.' using errcode = '22023';
  end if;
  for v_item in select * from jsonb_array_elements(p_entries) loop
    v_day := coalesce(nullif(v_item ->> 'date', '')::date, v_today);
    if v_day > v_today + 1 or v_day < v_today - 400 then
      raise exception 'The date % is out of range.', v_day using errcode = '22023';
    end if;
    insert into public.weigh_ins (user_id, measured_on, weight_kg, source)
    values (v_owner, v_day, round((v_item ->> 'kg')::numeric, 2), 'shortcut')
    on conflict (user_id, measured_on) do update set weight_kg = excluded.weight_kg, source = 'shortcut';
    v_saved := v_saved + 1;
  end loop;
  return v_saved;
end;
$$;

revoke all on function public.ingest_steps(text, jsonb), public.ingest_weight(text, jsonb) from public;
grant execute on function public.ingest_steps(text, jsonb), public.ingest_weight(text, jsonb) to anon, authenticated;
