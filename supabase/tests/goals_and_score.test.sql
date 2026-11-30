-- Checks for stage 2 (profile, goals, weigh-ins, day status, daily totals).
-- Runs after food_logging.test.sql, which created users A and B and A's Nutella entry.

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-00000000000a', false);

do $$
declare
  t record;
  n int;
begin
  -- Profile: one row per user, upserted.
  insert into public.profiles (sex, birthdate, height_cm, activity_level, country_code, timezone, onboarded_at)
  values ('female', '2000-06-15', 165, 'moderate', 'RO', 'Europe/Bucharest', now());
  insert into public.profiles (sex, height_cm) values ('female', 166)
  on conflict (user_id) do update set height_cm = excluded.height_cm;
  select count(*) into n from public.profiles; assert n = 1, 'profile should be one row';
  select height_cm into t from public.profiles; assert t.height_cm = 166, 'profile upsert failed';

  begin
    insert into public.profiles (user_id, country_code) values ('00000000-0000-4000-8000-00000000000a', 'romania')
    on conflict (user_id) do update set country_code = excluded.country_code;
    raise exception 'bad country code was allowed';
  exception when check_violation then null;
  end;

  -- Goals: one per day, replaced on the same day.
  insert into public.goal_history (effective_from, goal_type, rate_kg_per_week, kcal, protein_g, carbs_g, fat_g)
  values ('2026-11-29', 'cut', -0.5, 1540, 120, 150, 46);
  insert into public.goal_history (effective_from, goal_type, rate_kg_per_week, kcal, protein_g, carbs_g, fat_g, source)
  values ('2026-11-29', 'cut', -0.5, 1600, 120, 165, 46, 'manual')
  on conflict (user_id, effective_from) do update set kcal = excluded.kcal, carbs_g = excluded.carbs_g, source = excluded.source;
  select count(*) into n from public.goal_history; assert n = 1, 'goal should be replaced, not duplicated';
  begin
    insert into public.goal_history (effective_from, goal_type, kcal, protein_g, carbs_g, fat_g) values ('2026-12-01', 'cut', 300, 10, 10, 10);
    raise exception 'a 300 kcal target was allowed';
  exception when check_violation then null;
  end;

  -- Weigh-ins: one per day.
  insert into public.weigh_ins (measured_on, weight_kg, source) values ('2026-11-29', 60.4, 'onboarding');
  begin
    insert into public.weigh_ins (measured_on, weight_kg) values ('2026-11-29', 61);
    raise exception 'two weigh-ins on one day were allowed';
  exception when unique_violation then null;
  end;

  -- Day status.
  insert into public.day_status (log_date, status) values ('2026-11-29', 'complete');
  insert into public.day_status (log_date, status) values ('2026-11-29', 'incomplete')
  on conflict (user_id, log_date) do update set status = excluded.status;
  select status into t from public.day_status; assert t.status = 'incomplete', 'day status upsert failed';

  -- Daily totals add up my log (A logged 80.85 kcal of Nutella on 2026-11-29 earlier).
  insert into public.log_entries (log_date, name, amount, unit, kcal, protein_g, source) values ('2026-11-29', 'Quick', 1, 'quick', 200, 10, 'quick');
  select * into t from public.daily_totals where log_date = '2026-11-29';
  assert t.entries = 2 and t.kcal = 280.85 and t.protein_g = 10.95, format('daily totals wrong: %s', row_to_json(t));
end $$;

-- ── user B sees none of A's stage 2 data, including through the view ──
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-00000000000b', false);
do $$
declare
  n int;
begin
  select count(*) into n from public.profiles;     assert n = 0, 'B can see A''s profile';
  select count(*) into n from public.goal_history; assert n = 0, 'B can see A''s goals';
  select count(*) into n from public.weigh_ins;    assert n = 0, 'B can see A''s weight';
  select count(*) into n from public.day_status;   assert n = 0, 'B can see A''s day status';
  select count(*) into n from public.daily_totals; assert n = 0, 'B can see A''s daily totals through the view';
  begin
    insert into public.weigh_ins (user_id, measured_on, weight_kg) values ('00000000-0000-4000-8000-00000000000a', '2026-11-30', 99);
    raise exception 'B wrote a weigh-in for A';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
set role anon;
do $$
begin
  begin
    perform 1 from public.daily_totals limit 1;
    raise exception 'anon could read daily totals';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.profiles limit 1;
    raise exception 'anon could read profiles';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

select 'all goals and score checks passed' as result;
