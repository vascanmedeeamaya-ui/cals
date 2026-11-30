-- Checks for stage 5 (AI daily cap, weekly check-ins). Runs last; A has a profile.

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-00000000000a', false);

do $$
declare
  left_ int;
  n int;
begin
  update public.profiles set ai_daily_cap = 2;
  left_ := public.use_ai_request(); assert left_ = 1, format('expected 1 left, got %s', left_);
  left_ := public.use_ai_request(); assert left_ = 0, format('expected 0 left, got %s', left_);
  begin
    perform public.use_ai_request();
    raise exception 'the daily cap was not enforced';
  exception when raise_exception then null;
  end;
  select count into n from public.ai_usage; assert n = 2, format('a refused request should not count (count %s)', n);

  insert into public.tdee_estimates (week_start, est_tdee, formula_tdee, suggested_kcal, data_days) values ('2026-11-30', 2480, 2350, 1980, 21);
  begin
    insert into public.tdee_estimates (week_start, est_tdee, suggested_kcal, data_days) values ('2026-12-01', 2480, 1980, 21);
    raise exception 'a check-in on a Tuesday was allowed';
  exception when check_violation then null;
  end;
  update public.tdee_estimates set decision = 'applied', decided_at = now() where week_start = '2026-11-30';
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-00000000000b', false);
do $$
declare
  n int;
begin
  select count(*) into n from public.ai_usage; assert n = 0, 'B can see A''s AI usage';
  select count(*) into n from public.tdee_estimates; assert n = 0, 'B can see A''s check-ins';
  -- B has no profile: the default cap of 40 applies.
  assert public.use_ai_request() = 39, 'B should start with 39 left after one request';
end $$;

reset role;
set role anon;
do $$
begin
  begin
    perform public.use_ai_request();
    raise exception 'anon could use AI requests';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

select 'all AI and check-in checks passed' as result;
