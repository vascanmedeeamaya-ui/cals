-- Checks for the stage-1 food logging tables. Run on a local database after
-- supabase_shim.sql and the migrations (see supabase/tests/README.md).
-- Each check raises an error (and stops) if something is wrong.

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-00000000000a', 'a@example.com'),
  ('00000000-0000-4000-8000-00000000000b', 'b@example.com');

-- ── as user A ──
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-00000000000a', false);

do $$
declare
  slots int;
  breakfast uuid;
  food uuid;
  f record;
begin
  -- Default meals are created once, in order.
  perform public.ensure_meal_slots();
  perform public.ensure_meal_slots();
  select count(*) into slots from public.meal_slots;
  assert slots = 4, format('expected 4 meal slots, got %s', slots);
  select id into breakfast from public.meal_slots where name = 'Breakfast';
  assert breakfast is not null, 'Breakfast slot missing';

  -- A cached Open Food Facts food (user_id filled in automatically).
  insert into public.foods (source, external_id, barcode, name, brand, kcal_100, protein_100, carbs_100, fat_100)
  values ('off', '3017624010701', '3017624010701', 'Nutella', 'Ferrero', 539, 6.3, 57.5, 30.9)
  returning id into food;

  -- Caching the same product twice is refused (one copy per product).
  begin
    insert into public.foods (source, external_id, name, kcal_100) values ('off', '3017624010701', 'Nutella again', 539);
    raise exception 'duplicate OFF food was allowed';
  exception when unique_violation then null;
  end;

  -- Logging it bumps "recent" and remembers the amount.
  insert into public.log_entries (log_date, meal_slot_id, food_id, name, amount, unit, grams, kcal, protein_g, carbs_g, fat_g, source)
  values ('2026-11-29', breakfast, food, 'Nutella', 15, 'g', 15, 80.85, 0.95, 8.63, 4.64, 'search');
  select * into f from public.foods where id = food;
  assert f.use_count = 1 and f.last_amount = 15 and f.last_unit = 'g' and f.last_used_at is not null, 'usage was not bumped';

  -- Bad values are refused.
  begin
    insert into public.log_entries (log_date, name, amount, unit, kcal, source) values ('2026-11-29', 'x', 0, 'g', 10, 'quick');
    raise exception 'zero amount was allowed';
  exception when check_violation then null;
  end;
  begin
    insert into public.log_entries (log_date, name, amount, unit, kcal, source) values ('2026-11-29', 'x', 1, 'g', -5, 'quick');
    raise exception 'negative kcal was allowed';
  exception when check_violation then null;
  end;

  -- Saved meals.
  insert into public.saved_meals (id, name) values ('00000000-0000-4000-8000-0000000000a1', 'My usual breakfast');
  insert into public.saved_meal_items (saved_meal_id, food_id, name, amount, unit, grams, kcal)
  values ('00000000-0000-4000-8000-0000000000a1', food, 'Nutella', 15, 'g', 15, 80.85);

  -- updated_at is maintained.
  update public.foods set is_favorite = true where id = food;
  select * into f from public.foods where id = food;
  assert f.is_favorite and f.updated_at >= f.created_at, 'favorite/updated_at not saved';
end $$;

-- ── as user B: can't see or touch A's data ──
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-00000000000b', false);

do $$
declare
  n int;
begin
  select count(*) into n from public.foods;          assert n = 0, 'B can see A''s foods';
  select count(*) into n from public.log_entries;    assert n = 0, 'B can see A''s log';
  select count(*) into n from public.meal_slots;     assert n = 0, 'B can see A''s meals';
  select count(*) into n from public.saved_meals;    assert n = 0, 'B can see A''s saved meals';
  select count(*) into n from public.saved_meal_items; assert n = 0, 'B can see A''s saved meal items';

  update public.foods set name = 'hacked';
  delete from public.log_entries;

  -- B can't write rows that belong to A.
  begin
    insert into public.foods (user_id, source, name, kcal_100) values ('00000000-0000-4000-8000-00000000000a', 'custom', 'sneaky', 1);
    raise exception 'B inserted a food for A';
  exception when insufficient_privilege then null;
  end;

  -- B gets their own default meals, separate from A's.
  perform public.ensure_meal_slots();
  select count(*) into n from public.meal_slots; assert n = 4, 'B should have their own 4 meals';
end $$;

-- ── back as A: nothing was changed by B ──
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-00000000000a', false);
do $$
declare
  n int;
begin
  select count(*) into n from public.foods where name = 'Nutella'; assert n = 1, 'A''s food was changed by B';
  select count(*) into n from public.log_entries;                assert n = 1, 'A''s log was deleted by B';
  select count(*) into n from public.meal_slots;                 assert n = 4, 'A should still have 4 meals';
end $$;

-- ── anonymous visitors can't read anything ──
reset role;
set role anon;
do $$
begin
  begin
    perform 1 from public.foods limit 1;
    raise exception 'anon could read foods';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.ensure_meal_slots();
    raise exception 'anon could call ensure_meal_slots';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

select 'all food logging checks passed' as result;
