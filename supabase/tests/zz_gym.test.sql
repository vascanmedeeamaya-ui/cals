-- Checks for stage 4 (the gym log). Runs after the other test files: users A and B exist,
-- and A has a profile. (Named zz_ so it runs last.)

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-00000000000a', false);

do $$
declare
  n int;
  bench uuid;
  mine uuid;
  routine uuid;
  w uuid;
  we uuid;
begin
  -- The shared library is there, and read-only.
  select count(*) into n from public.exercises where user_id is null;
  assert n >= 100, format('expected about 100 library exercises, got %s', n);
  select id into bench from public.exercises where name = 'Bench Press' and user_id is null;
  begin
    insert into public.exercises (user_id, name, muscle_group) values (null, 'Fake library', 'chest');
    raise exception 'a library exercise could be added';
  exception when insufficient_privilege then null;
  end;
  update public.exercises set name = 'Changed' where id = bench;
  select count(*) into n from public.exercises where name = 'Bench Press'; assert n = 1, 'a library exercise could be renamed';
  delete from public.exercises where id = bench;
  select count(*) into n from public.exercises where id = bench; assert n = 1, 'a library exercise could be deleted';

  -- My own exercise; names are unique per person (ignoring case).
  insert into public.exercises (name, muscle_group, equipment) values ('Zercher Squat', 'quads', 'barbell') returning id into mine;
  begin
    insert into public.exercises (name, muscle_group) values ('zercher squat', 'quads');
    raise exception 'a duplicate exercise name was allowed';
  exception when unique_violation then null;
  end;

  -- A routine using a library exercise and my own.
  insert into public.routines (name) values ('Leg Day') returning id into routine;
  insert into public.routine_exercises (routine_id, exercise_id, sort_order, target_sets, target_reps) values (routine, mine, 0, 4, 6), (routine, bench, 1, 3, 8);

  -- A finished workout: one done set, one planned (not done) set.
  insert into public.workouts (workout_date, started_at, ended_at, routine_id, kind, status)
  values ('2026-11-28', '2026-11-28 17:00+00', '2026-11-28 18:05+00', routine, 'full', 'finished') returning id into w;
  insert into public.workout_exercises (workout_id, exercise_id, sort_order) values (w, bench, 0) returning id into we;
  insert into public.workout_sets (workout_exercise_id, sort_order, weight_kg, reps, completed_at) values (we, 0, 60, 8, now()), (we, 1, 60, null, null);
  -- An in-progress workout's sets don't count as history yet.
  insert into public.workouts (workout_date, status) values ('2026-11-30', 'in_progress') returning id into w;
  insert into public.workout_exercises (workout_id, exercise_id) values (w, bench) returning id into we;
  insert into public.workout_sets (workout_exercise_id, weight_kg, reps, completed_at) values (we, 100, 1, now());
  select count(*) into n from public.set_history; assert n = 1, format('set history should hold 1 set, got %s', n);

  -- A quick check-in.
  insert into public.workouts (workout_date, kind) values ('2026-11-29', 'checkin');

  -- History can't be rewritten by deleting an exercise that was lifted.
  begin
    insert into public.workout_exercises (workout_id, exercise_id) values (w, mine);
    delete from public.exercises where id = mine;
    raise exception 'an exercise with history could be deleted';
  exception when foreign_key_violation then null;
  end;

  select rest_timer_s into n from public.profiles; assert n = 90, 'rest timer should default to 90 s';
  begin
    update public.profiles set rest_timer_s = 5;
    raise exception 'a 5 s rest timer was allowed';
  exception when check_violation then null;
  end;
  begin
    insert into public.workouts (workout_date, started_at, ended_at) values ('2026-11-30', '2026-11-30 10:00+00', '2026-11-30 09:00+00');
    raise exception 'a workout ending before it started was allowed';
  exception when check_violation then null;
  end;
end $$;

-- ── as user B ──
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-00000000000b', false);
do $$
declare
  n int;
  a_routine uuid;
  a_exercise uuid;
  b_workout uuid;
  bench uuid;
begin
  select count(*) into n from public.exercises where user_id is not null; assert n = 0, 'B can see A''s exercises';
  select count(*) into n from public.routines; assert n = 0, 'B can see A''s routines';
  select count(*) into n from public.workouts; assert n = 0, 'B can see A''s workouts';
  select count(*) into n from public.set_history; assert n = 0, 'B can see A''s set history';
  select count(*) into n from public.exercises; assert n >= 100, 'B should see the library';

  -- B can't attach things to A's routine or use A's own exercise, even knowing the ids.
  reset role;
  select id into a_routine from public.routines limit 1;
  select id into a_exercise from public.exercises where name = 'Zercher Squat';
  set role authenticated;
  select id into bench from public.exercises where name = 'Bench Press';
  begin
    insert into public.routine_exercises (routine_id, exercise_id) values (a_routine, bench);
    raise exception 'B added to A''s routine';
  exception when insufficient_privilege then null;
  end;
  insert into public.workouts (workout_date) values ('2026-11-30') returning id into b_workout;
  begin
    insert into public.workout_exercises (workout_id, exercise_id) values (b_workout, a_exercise);
    raise exception 'B used A''s own exercise';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.workouts (workout_date, routine_id) values ('2026-11-30', a_routine);
    raise exception 'B linked a workout to A''s routine';
  exception when insufficient_privilege then null;
  end;
end $$;

-- ── as A again: deleting a workout removes its exercises and sets ──
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-00000000000a', false);
do $$
declare
  n int;
begin
  delete from public.workouts where status = 'in_progress';
  select count(*) into n from public.workout_sets where weight_kg = 100; assert n = 0, 'sets should go with their workout';
end $$;

reset role;
set role anon;
do $$
begin
  begin
    perform 1 from public.exercises limit 1;
    raise exception 'anon could read exercises';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.set_history limit 1;
    raise exception 'anon could read set history';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

select 'all gym checks passed' as result;
