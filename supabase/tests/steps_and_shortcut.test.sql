-- Checks for stage 3 (steps, Shortcut tokens, the ingest functions).
-- Runs after goals_and_score.test.sql: users A and B exist, and A's profile timezone is Europe/Bucharest.

-- ── as user A: steps and a token ──
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-00000000000a', false);

do $$
declare
  n int;
begin
  insert into public.steps_daily (day, steps) values ('2026-11-28', 6000);
  insert into public.steps_daily (day, steps) values ('2026-11-28', 6500)
  on conflict (user_id, day) do update set steps = excluded.steps;
  select steps into n from public.steps_daily where day = '2026-11-28';
  assert n = 6500, 'steps upsert failed';
  begin
    insert into public.steps_daily (day, steps) values ('2026-11-27', -5);
    raise exception 'negative steps were allowed';
  exception when check_violation then null;
  end;

  -- The token "kar_test_token_a" is stored as its hash only.
  insert into public.api_tokens (token_hash, hint) values (encode(sha256('kar_test_token_a'::bytea), 'hex'), 'en_a');
  insert into public.api_tokens (token_hash, hint, label) values (encode(sha256('kar_old_token_a'::bytea), 'hex'), 'en_a', 'Old phone');
  update public.api_tokens set revoked_at = now() where label = 'Old phone';
  select count(*) into n from public.api_tokens; assert n = 2, 'A should see 2 tokens';

  begin
    perform token_hash from public.api_tokens;
    raise exception 'the token hash could be read back';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.api_tokens set token_hash = repeat('0', 64);
    raise exception 'the token hash could be changed';
  exception when insufficient_privilege then null;
  end;
end $$;

-- ── as user B: can't see A's steps or tokens; has a token of their own ──
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-00000000000b', false);
do $$
declare
  n int;
begin
  select count(*) into n from public.steps_daily; assert n = 0, 'B can see A''s steps';
  select count(*) into n from public.api_tokens; assert n = 0, 'B can see A''s tokens';
  insert into public.api_tokens (token_hash, hint) values (encode(sha256('kar_test_token_b'::bytea), 'hex'), 'en_b');
  begin
    insert into public.steps_daily (user_id, day, steps) values ('00000000-0000-4000-8000-00000000000a', '2026-11-26', 1);
    raise exception 'B wrote steps for A';
  exception when insufficient_privilege then null;
  end;
end $$;

-- ── as the Shortcut (anon, with only a token) ──
reset role;
set role anon;
select set_config('request.jwt.claim.sub', '', false);
do $$
declare
  n int;
begin
  begin
    perform 1 from public.steps_daily limit 1;
    raise exception 'anon could read steps';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.api_tokens limit 1;
    raise exception 'anon could read tokens';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.karori_token_owner('kar_test_token_a');
    raise exception 'anon could call the internal token lookup';
  exception when insufficient_privilege then null;
  end;

  -- Several days at once, plus one without a date (= today where A lives).
  n := public.ingest_steps('kar_test_token_a', '[{"date": "2026-11-28", "steps": 8421}, {"date": "2026-11-29", "steps": 10234.6}, {"steps": 512}]');
  assert n = 3, 'ingest_steps should save 3 days';
  n := public.ingest_weight('kar_test_token_a', '[{"kg": 72.45}]');
  assert n = 1, 'ingest_weight should save 1';

  -- B's token only writes to B.
  n := public.ingest_steps('kar_test_token_b', '[{"date": "2026-11-29", "steps": 4000}]');
  assert n = 1, 'B''s ingest failed';

  begin
    perform public.ingest_steps('kar_wrong', '[{"steps": 1}]');
    raise exception 'a wrong token was accepted';
  exception when invalid_authorization_specification then null;
  end;
  begin
    perform public.ingest_steps('kar_old_token_a', '[{"steps": 1}]');
    raise exception 'a revoked token was accepted';
  exception when invalid_authorization_specification then null;
  end;
  begin
    perform public.ingest_steps('kar_test_token_a', jsonb_build_array(jsonb_build_object('date', current_date + 5, 'steps', 1)));
    raise exception 'a date in the future was accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.ingest_steps('kar_test_token_a', (select jsonb_agg(jsonb_build_object('steps', 1)) from generate_series(1, 63)));
    raise exception '63 days at once were accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.ingest_steps('kar_test_token_a', '{"steps": 1}');
    raise exception 'a non-list was accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.ingest_weight('kar_test_token_a', '[{"kg": 900}]');
    raise exception 'a 900 kg weigh-in was accepted';
  exception when check_violation then null;
  end;
end $$;
reset role;

-- ── back as A: the Shortcut's data arrived, in the right account ──
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-00000000000a', false);
do $$
declare
  r record;
  n int;
  a_today date := (now() at time zone 'Europe/Bucharest')::date;
begin
  select steps, source into r from public.steps_daily where day = '2026-11-28';
  assert r.steps = 8421 and r.source = 'shortcut', 'the Shortcut should overwrite the manual steps';
  select steps into n from public.steps_daily where day = '2026-11-29';
  assert n = 10235, 'steps should be rounded';
  select steps into n from public.steps_daily where day = a_today;
  assert n = 512, 'an entry without a date should land on today in A''s timezone';
  select weight_kg, source into r from public.weigh_ins where measured_on = a_today;
  assert r.weight_kg = 72.45 and r.source = 'shortcut', 'the Shortcut weigh-in is missing';
  select count(*) into n from public.steps_daily where steps = 4000; assert n = 0, 'B''s steps landed in A''s account';
  select count(*) into n from public.api_tokens where last_used_at is not null; assert n = 1, 'last_used_at should be set on the token that was used';
end $$;
reset role;

select 'all steps and shortcut checks passed' as result;
