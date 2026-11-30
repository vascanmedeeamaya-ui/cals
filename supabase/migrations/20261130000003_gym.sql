-- Karori, stage 4: the gym log.
-- A shared exercise library (seeded below, read-only) plus my own exercises, routines
-- ("Push Day"), workouts (full sessions or a quick check-in), and every set I lift.

-- ───────────────────────────── exercises ─────────────────────────────
-- user_id is null for the shared library; my own exercises have my user_id.
create table public.exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  muscle_group text not null check (muscle_group in ('chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms', 'quads', 'hamstrings', 'glutes', 'calves', 'core', 'full_body', 'cardio')),
  equipment text not null default 'other' check (equipment in ('barbell', 'dumbbell', 'machine', 'cable', 'bodyweight', 'kettlebell', 'band', 'smith', 'ez_bar', 'other')),
  kind text not null default 'weight_reps' check (kind in ('weight_reps', 'bodyweight_reps', 'timed')),
  created_at timestamptz not null default now()
);
create unique index exercises_own_name_idx on public.exercises (user_id, lower(name)) where user_id is not null;

-- ───────────────────────────── routines ─────────────────────────────
create table public.routines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  notes text check (char_length(notes) <= 1000),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger routines_touch_updated_at before update on public.routines
for each row execute function public.touch_updated_at();

create table public.routine_exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  routine_id uuid not null references public.routines (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id) on delete cascade,
  sort_order integer not null default 0,
  target_sets integer not null default 3 check (target_sets between 1 and 20),
  target_reps integer check (target_reps between 1 and 100),
  rest_s integer check (rest_s between 15 and 600)
);

-- ───────────────────────────── workouts ─────────────────────────────
-- kind 'checkin' is the quick "Gym ✓" for days I trained without logging details.
create table public.workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  workout_date date not null,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  routine_id uuid references public.routines (id) on delete set null,
  name text check (char_length(name) <= 80),
  notes text check (char_length(notes) <= 2000),
  kind text not null default 'full' check (kind in ('full', 'checkin')),
  status text not null default 'finished' check (status in ('in_progress', 'finished')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ended_at is null or ended_at >= started_at)
);
create trigger workouts_touch_updated_at before update on public.workouts
for each row execute function public.touch_updated_at();

create table public.workout_exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  workout_id uuid not null references public.workouts (id) on delete cascade,
  -- An exercise that has been lifted can't be deleted (that would rewrite history).
  exercise_id uuid not null references public.exercises (id) on delete restrict,
  sort_order integer not null default 0,
  notes text check (char_length(notes) <= 1000)
);

create table public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  workout_exercise_id uuid not null references public.workout_exercises (id) on delete cascade,
  sort_order integer not null default 0,
  weight_kg numeric check (weight_kg between 0 and 1000),
  reps integer check (reps between 0 and 1000),
  duration_s integer check (duration_s between 0 and 86400),
  distance_m numeric check (distance_m between 0 and 1000000),
  rpe numeric check (rpe between 1 and 10),
  completed_at timestamptz
);

alter table public.profiles add column rest_timer_s integer not null default 90 check (rest_timer_s between 15 and 600);

-- Every completed set from finished workouts, flat: for "last time", PRs and charts.
create view public.set_history with (security_invoker = true) as
select
  s.id as set_id,
  s.user_id,
  w.id as workout_id,
  w.workout_date,
  w.started_at,
  we.exercise_id,
  s.sort_order,
  s.weight_kg,
  s.reps,
  s.duration_s,
  s.distance_m,
  s.rpe
from public.workout_sets s
join public.workout_exercises we on we.id = s.workout_exercise_id
join public.workouts w on w.id = we.workout_id
where w.status = 'finished' and s.completed_at is not null;

-- ───────────────────────────── security ─────────────────────────────
alter table public.exercises enable row level security;
alter table public.routines enable row level security;
alter table public.routine_exercises enable row level security;
alter table public.workouts enable row level security;
alter table public.workout_exercises enable row level security;
alter table public.workout_sets enable row level security;

-- The shared library is readable by everyone signed in; only my own exercises are writable.
create policy "read library and own" on public.exercises for select to authenticated
  using (user_id is null or user_id = (select auth.uid()));
create policy "add own" on public.exercises for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "change own" on public.exercises for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "delete own" on public.exercises for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "own routines" on public.routines for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
-- Children may only point at things I can see (my routine/workout, an exercise I can read).
create policy "own routine exercises" on public.routine_exercises for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.routines r where r.id = routine_id)
    and exists (select 1 from public.exercises e where e.id = exercise_id)
  );
create policy "own workouts" on public.workouts for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (routine_id is null or exists (select 1 from public.routines r where r.id = routine_id))
  );
create policy "own workout exercises" on public.workout_exercises for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.workouts w where w.id = workout_id)
    and exists (select 1 from public.exercises e where e.id = exercise_id)
  );
create policy "own sets" on public.workout_sets for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.workout_exercises we where we.id = workout_exercise_id)
  );

revoke all on public.exercises, public.routines, public.routine_exercises, public.workouts, public.workout_exercises, public.workout_sets, public.set_history from anon;
grant select, insert, update, delete on public.exercises, public.routines, public.routine_exercises, public.workouts, public.workout_exercises, public.workout_sets to authenticated;
grant select on public.set_history to authenticated;

create index exercises_user_idx on public.exercises (user_id);
create index routine_exercises_routine_idx on public.routine_exercises (routine_id, sort_order);
create index workouts_user_date_idx on public.workouts (user_id, workout_date);
create index workout_exercises_workout_idx on public.workout_exercises (workout_id, sort_order);
create index workout_exercises_exercise_idx on public.workout_exercises (user_id, exercise_id);
create index workout_sets_exercise_idx on public.workout_sets (workout_exercise_id, sort_order);

-- ───────────────────────────── the library ─────────────────────────────
insert into public.exercises (user_id, name, muscle_group, equipment, kind) values
  -- chest
  (null, 'Bench Press', 'chest', 'barbell', 'weight_reps'),
  (null, 'Incline Bench Press', 'chest', 'barbell', 'weight_reps'),
  (null, 'Decline Bench Press', 'chest', 'barbell', 'weight_reps'),
  (null, 'Dumbbell Bench Press', 'chest', 'dumbbell', 'weight_reps'),
  (null, 'Incline Dumbbell Press', 'chest', 'dumbbell', 'weight_reps'),
  (null, 'Dumbbell Fly', 'chest', 'dumbbell', 'weight_reps'),
  (null, 'Cable Fly', 'chest', 'cable', 'weight_reps'),
  (null, 'Chest Press', 'chest', 'machine', 'weight_reps'),
  (null, 'Pec Deck', 'chest', 'machine', 'weight_reps'),
  (null, 'Smith Machine Bench Press', 'chest', 'smith', 'weight_reps'),
  (null, 'Push-up', 'chest', 'bodyweight', 'bodyweight_reps'),
  (null, 'Dip', 'chest', 'bodyweight', 'bodyweight_reps'),
  -- back
  (null, 'Deadlift', 'back', 'barbell', 'weight_reps'),
  (null, 'Barbell Row', 'back', 'barbell', 'weight_reps'),
  (null, 'Pendlay Row', 'back', 'barbell', 'weight_reps'),
  (null, 'Dumbbell Row', 'back', 'dumbbell', 'weight_reps'),
  (null, 'T-Bar Row', 'back', 'other', 'weight_reps'),
  (null, 'Chest-Supported Row', 'back', 'machine', 'weight_reps'),
  (null, 'Seated Cable Row', 'back', 'cable', 'weight_reps'),
  (null, 'Lat Pulldown', 'back', 'cable', 'weight_reps'),
  (null, 'Close-Grip Lat Pulldown', 'back', 'cable', 'weight_reps'),
  (null, 'Straight-Arm Pulldown', 'back', 'cable', 'weight_reps'),
  (null, 'Pull-up', 'back', 'bodyweight', 'bodyweight_reps'),
  (null, 'Chin-up', 'back', 'bodyweight', 'bodyweight_reps'),
  (null, 'Inverted Row', 'back', 'bodyweight', 'bodyweight_reps'),
  (null, 'Back Extension', 'back', 'bodyweight', 'bodyweight_reps'),
  (null, 'Rack Pull', 'back', 'barbell', 'weight_reps'),
  (null, 'Shrug', 'back', 'dumbbell', 'weight_reps'),
  -- shoulders
  (null, 'Overhead Press', 'shoulders', 'barbell', 'weight_reps'),
  (null, 'Seated Dumbbell Press', 'shoulders', 'dumbbell', 'weight_reps'),
  (null, 'Arnold Press', 'shoulders', 'dumbbell', 'weight_reps'),
  (null, 'Shoulder Press', 'shoulders', 'machine', 'weight_reps'),
  (null, 'Lateral Raise', 'shoulders', 'dumbbell', 'weight_reps'),
  (null, 'Cable Lateral Raise', 'shoulders', 'cable', 'weight_reps'),
  (null, 'Front Raise', 'shoulders', 'dumbbell', 'weight_reps'),
  (null, 'Rear Delt Fly', 'shoulders', 'dumbbell', 'weight_reps'),
  (null, 'Reverse Pec Deck', 'shoulders', 'machine', 'weight_reps'),
  (null, 'Face Pull', 'shoulders', 'cable', 'weight_reps'),
  (null, 'Upright Row', 'shoulders', 'barbell', 'weight_reps'),
  -- biceps
  (null, 'Barbell Curl', 'biceps', 'barbell', 'weight_reps'),
  (null, 'EZ-Bar Curl', 'biceps', 'ez_bar', 'weight_reps'),
  (null, 'Dumbbell Curl', 'biceps', 'dumbbell', 'weight_reps'),
  (null, 'Hammer Curl', 'biceps', 'dumbbell', 'weight_reps'),
  (null, 'Incline Dumbbell Curl', 'biceps', 'dumbbell', 'weight_reps'),
  (null, 'Preacher Curl', 'biceps', 'ez_bar', 'weight_reps'),
  (null, 'Concentration Curl', 'biceps', 'dumbbell', 'weight_reps'),
  (null, 'Cable Curl', 'biceps', 'cable', 'weight_reps'),
  -- triceps
  (null, 'Triceps Pushdown', 'triceps', 'cable', 'weight_reps'),
  (null, 'Overhead Cable Extension', 'triceps', 'cable', 'weight_reps'),
  (null, 'Skull Crusher', 'triceps', 'ez_bar', 'weight_reps'),
  (null, 'Close-Grip Bench Press', 'triceps', 'barbell', 'weight_reps'),
  (null, 'Dumbbell Overhead Extension', 'triceps', 'dumbbell', 'weight_reps'),
  (null, 'Triceps Kickback', 'triceps', 'dumbbell', 'weight_reps'),
  (null, 'Bench Dip', 'triceps', 'bodyweight', 'bodyweight_reps'),
  -- forearms
  (null, 'Wrist Curl', 'forearms', 'dumbbell', 'weight_reps'),
  (null, 'Reverse Curl', 'forearms', 'ez_bar', 'weight_reps'),
  -- quads
  (null, 'Back Squat', 'quads', 'barbell', 'weight_reps'),
  (null, 'Front Squat', 'quads', 'barbell', 'weight_reps'),
  (null, 'Leg Press', 'quads', 'machine', 'weight_reps'),
  (null, 'Hack Squat', 'quads', 'machine', 'weight_reps'),
  (null, 'Smith Machine Squat', 'quads', 'smith', 'weight_reps'),
  (null, 'Goblet Squat', 'quads', 'dumbbell', 'weight_reps'),
  (null, 'Bulgarian Split Squat', 'quads', 'dumbbell', 'weight_reps'),
  (null, 'Walking Lunge', 'quads', 'dumbbell', 'weight_reps'),
  (null, 'Step-up', 'quads', 'dumbbell', 'weight_reps'),
  (null, 'Leg Extension', 'quads', 'machine', 'weight_reps'),
  (null, 'Bodyweight Squat', 'quads', 'bodyweight', 'bodyweight_reps'),
  -- hamstrings
  (null, 'Romanian Deadlift', 'hamstrings', 'barbell', 'weight_reps'),
  (null, 'Dumbbell Romanian Deadlift', 'hamstrings', 'dumbbell', 'weight_reps'),
  (null, 'Lying Leg Curl', 'hamstrings', 'machine', 'weight_reps'),
  (null, 'Seated Leg Curl', 'hamstrings', 'machine', 'weight_reps'),
  (null, 'Good Morning', 'hamstrings', 'barbell', 'weight_reps'),
  (null, 'Nordic Curl', 'hamstrings', 'bodyweight', 'bodyweight_reps'),
  -- glutes
  (null, 'Hip Thrust', 'glutes', 'barbell', 'weight_reps'),
  (null, 'Glute Bridge', 'glutes', 'bodyweight', 'bodyweight_reps'),
  (null, 'Sumo Deadlift', 'glutes', 'barbell', 'weight_reps'),
  (null, 'Cable Kickback', 'glutes', 'cable', 'weight_reps'),
  (null, 'Hip Abduction', 'glutes', 'machine', 'weight_reps'),
  (null, 'Kettlebell Swing', 'glutes', 'kettlebell', 'weight_reps'),
  -- calves
  (null, 'Standing Calf Raise', 'calves', 'machine', 'weight_reps'),
  (null, 'Seated Calf Raise', 'calves', 'machine', 'weight_reps'),
  (null, 'Single-Leg Calf Raise', 'calves', 'bodyweight', 'bodyweight_reps'),
  -- core
  (null, 'Plank', 'core', 'bodyweight', 'timed'),
  (null, 'Side Plank', 'core', 'bodyweight', 'timed'),
  (null, 'Crunch', 'core', 'bodyweight', 'bodyweight_reps'),
  (null, 'Hanging Leg Raise', 'core', 'bodyweight', 'bodyweight_reps'),
  (null, 'Cable Crunch', 'core', 'cable', 'weight_reps'),
  (null, 'Ab Wheel Rollout', 'core', 'other', 'bodyweight_reps'),
  (null, 'Russian Twist', 'core', 'bodyweight', 'bodyweight_reps'),
  (null, 'Dead Bug', 'core', 'bodyweight', 'bodyweight_reps'),
  (null, 'Pallof Press', 'core', 'cable', 'weight_reps'),
  -- full body
  (null, 'Power Clean', 'full_body', 'barbell', 'weight_reps'),
  (null, 'Thruster', 'full_body', 'barbell', 'weight_reps'),
  (null, 'Burpee', 'full_body', 'bodyweight', 'bodyweight_reps'),
  (null, 'Farmer''s Carry', 'full_body', 'dumbbell', 'timed'),
  (null, 'Kettlebell Goblet Clean', 'full_body', 'kettlebell', 'weight_reps'),
  -- cardio
  (null, 'Running', 'cardio', 'other', 'timed'),
  (null, 'Treadmill', 'cardio', 'machine', 'timed'),
  (null, 'Walking', 'cardio', 'other', 'timed'),
  (null, 'Cycling', 'cardio', 'other', 'timed'),
  (null, 'Stationary Bike', 'cardio', 'machine', 'timed'),
  (null, 'Rowing Machine', 'cardio', 'machine', 'timed'),
  (null, 'Elliptical', 'cardio', 'machine', 'timed'),
  (null, 'Stair Climber', 'cardio', 'machine', 'timed'),
  (null, 'Jump Rope', 'cardio', 'other', 'timed'),
  (null, 'Swimming', 'cardio', 'other', 'timed');
