-- Safe-Guard Gym Tracker: Initial Schema + Row Level Security (RLS)
-- Run in Supabase SQL Editor or via Drizzle / Supabase CLI migrations.

create extension if not exists "pgcrypto";

-- 1. exercises (composite PK (user_id, id) so seed IDs are multi-user safe)
create table if not exists public.exercises (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  muscle_group text not null check (muscle_group in ('chest', 'back', 'legs', 'shoulders', 'arms', 'core')),
  equipment_type text not null check (equipment_type in ('barbell', 'dumbbell', 'machine', 'bodyweight')),
  tracking_mode text not null default 'reps' check (tracking_mode in ('reps', 'seconds')),
  load_step real not null default 1,
  default_load real,
  setup_note text,
  breathing_cue text not null,
  status text not null default 'approved' check (status in ('approved', 'caution', 'paused')),
  substitute_ids text[] not null default '{}'::text[],
  primary key (user_id, id)
);

-- 2. templates
create table if not exists public.templates (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  sort_order integer not null default 0,
  items jsonb not null default '[]'::jsonb,
  primary key (user_id, id)
);

-- 3. workout_logs
create table if not exists public.workout_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  template_id text not null,
  template_name text not null,
  started_at timestamptz not null,
  completed_at timestamptz not null,
  duration_seconds integer not null,
  meal_at_515 boolean,
  energy_level integer check (energy_level is null or (energy_level >= 1 and energy_level <= 5)),
  morning_weight_kg real,
  post_check jsonb,
  note text
);

-- 4. workout_sets
create table if not exists public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  workout_log_id uuid not null references public.workout_logs(id) on delete cascade,
  exercise_id text not null,
  set_number integer not null,
  equipment_type text not null check (equipment_type in ('barbell', 'dumbbell', 'machine', 'bodyweight')),
  tracking_mode text not null default 'reps' check (tracking_mode in ('reps', 'seconds')),
  load_value real,
  value integer not null,
  completed boolean not null default false
);

-- 5. symptom_logs
create table if not exists public.symptom_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  workout_log_id uuid not null references public.workout_logs(id) on delete cascade,
  exercise_id text not null,
  created_at timestamptz not null default now(),
  type text not null check (type in ('abdominal_pressure', 'hip_tingling', 'dizziness', 'back_pain')),
  severity integer not null check (severity >= 1 and severity <= 3)
);

-- 6. stretch_logs
create table if not exists public.stretch_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  completed_at timestamptz not null default now(),
  duration_seconds integer not null
);

-- 7. back_routine_logs
create table if not exists public.back_routine_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  completed_at timestamptz not null default now(),
  duration_seconds integer not null
);

-- Indexes for user_id and common queries
create index if not exists idx_exercises_user_id on public.exercises (user_id);
create index if not exists idx_templates_user_id on public.templates (user_id, sort_order);
create index if not exists idx_workout_logs_user_completed on public.workout_logs (user_id, completed_at desc);
create index if not exists idx_workout_sets_user_log on public.workout_sets (user_id, workout_log_id);
create index if not exists idx_workout_sets_user_ex on public.workout_sets (user_id, exercise_id);
create index if not exists idx_symptom_logs_user_log on public.symptom_logs (user_id, workout_log_id);
create index if not exists idx_stretch_logs_user_completed on public.stretch_logs (user_id, completed_at desc);
create index if not exists idx_back_routine_logs_user_completed on public.back_routine_logs (user_id, completed_at desc);

-- Enable Row Level Security on every user-owned table
alter table public.exercises enable row level security;
alter table public.templates enable row level security;
alter table public.workout_logs enable row level security;
alter table public.workout_sets enable row level security;
alter table public.symptom_logs enable row level security;
alter table public.stretch_logs enable row level security;
alter table public.back_routine_logs enable row level security;

-- RLS Policies: authenticated users can only access their own rows
-- exercises
create policy "exercises_select_own" on public.exercises for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "exercises_insert_own" on public.exercises for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "exercises_update_own" on public.exercises for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "exercises_delete_own" on public.exercises for delete to authenticated
  using ((select auth.uid()) = user_id);

-- templates
create policy "templates_select_own" on public.templates for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "templates_insert_own" on public.templates for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "templates_update_own" on public.templates for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "templates_delete_own" on public.templates for delete to authenticated
  using ((select auth.uid()) = user_id);

-- workout_logs
create policy "workout_logs_select_own" on public.workout_logs for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "workout_logs_insert_own" on public.workout_logs for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "workout_logs_update_own" on public.workout_logs for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "workout_logs_delete_own" on public.workout_logs for delete to authenticated
  using ((select auth.uid()) = user_id);

-- workout_sets
create policy "workout_sets_select_own" on public.workout_sets for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "workout_sets_insert_own" on public.workout_sets for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "workout_sets_update_own" on public.workout_sets for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "workout_sets_delete_own" on public.workout_sets for delete to authenticated
  using ((select auth.uid()) = user_id);

-- symptom_logs
create policy "symptom_logs_select_own" on public.symptom_logs for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "symptom_logs_insert_own" on public.symptom_logs for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "symptom_logs_update_own" on public.symptom_logs for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "symptom_logs_delete_own" on public.symptom_logs for delete to authenticated
  using ((select auth.uid()) = user_id);

-- stretch_logs
create policy "stretch_logs_select_own" on public.stretch_logs for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "stretch_logs_insert_own" on public.stretch_logs for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "stretch_logs_update_own" on public.stretch_logs for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "stretch_logs_delete_own" on public.stretch_logs for delete to authenticated
  using ((select auth.uid()) = user_id);

-- back_routine_logs
create policy "back_routine_logs_select_own" on public.back_routine_logs for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "back_routine_logs_insert_own" on public.back_routine_logs for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "back_routine_logs_delete_own" on public.back_routine_logs for delete to authenticated
  using ((select auth.uid()) = user_id);
