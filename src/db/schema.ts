import { sql } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgSchema,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import type {
  EquipmentType,
  ExerciseStatus,
  MuscleGroup,
  PostCheck,
  SymptomSeverity,
  SymptomType,
  TemplateItem,
  TrackingMode,
} from '@/types';

const authSchema = pgSchema('auth');

export const authUsers = authSchema.table('users', {
  id: uuid('id').primaryKey(),
});

export const exercises = pgTable(
  'exercises',
  {
    id: text('id').notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => authUsers.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    muscleGroup: text('muscle_group').$type<MuscleGroup>().notNull(),
    equipmentType: text('equipment_type').$type<EquipmentType>().notNull(),
    trackingMode: text('tracking_mode').$type<TrackingMode>().notNull().default('reps'),
    loadStep: real('load_step').notNull().default(1),
    defaultLoad: real('default_load'),
    setupNote: text('setup_note'),
    breathingCue: text('breathing_cue').notNull(),
    status: text('status').$type<ExerciseStatus>().notNull().default('approved'),
    substituteIds: text('substitute_ids')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
  },
  (table) => [primaryKey({ columns: [table.userId, table.id] })]
);

export const templates = pgTable(
  'templates',
  {
    id: text('id').notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => authUsers.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    items: jsonb('items').$type<TemplateItem[]>().notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.id] })]
);

export const workoutLogs = pgTable('workout_logs', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id')
    .notNull()
    .references(() => authUsers.id, { onDelete: 'cascade' }),
  templateId: text('template_id').notNull(),
  templateName: text('template_name').notNull(),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
  completedAt: timestamp('completed_at', { withTimezone: true }).notNull(),
  durationSeconds: integer('duration_seconds').notNull(),
  mealAt515: boolean('meal_at_515'),
  energyLevel: integer('energy_level'),
  morningWeightKg: real('morning_weight_kg'),
  postCheck: jsonb('post_check').$type<PostCheck>(),
  note: text('note'),
});

export const workoutSets = pgTable('workout_sets', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id')
    .notNull()
    .references(() => authUsers.id, { onDelete: 'cascade' }),
  workoutLogId: uuid('workout_log_id')
    .notNull()
    .references(() => workoutLogs.id, { onDelete: 'cascade' }),
  exerciseId: text('exercise_id').notNull(),
  setNumber: integer('set_number').notNull(),
  equipmentType: text('equipment_type').$type<EquipmentType>().notNull(),
  trackingMode: text('tracking_mode').$type<TrackingMode>().notNull().default('reps'),
  loadValue: real('load_value'),
  value: integer('value').notNull(),
  completed: boolean('completed').notNull().default(false),
});

export const symptomLogs = pgTable('symptom_logs', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id')
    .notNull()
    .references(() => authUsers.id, { onDelete: 'cascade' }),
  workoutLogId: uuid('workout_log_id')
    .notNull()
    .references(() => workoutLogs.id, { onDelete: 'cascade' }),
  exerciseId: text('exercise_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  type: text('type').$type<SymptomType>().notNull(),
  severity: integer('severity').$type<SymptomSeverity>().notNull(),
});

export const stretchLogs = pgTable('stretch_logs', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id')
    .notNull()
    .references(() => authUsers.id, { onDelete: 'cascade' }),
  completedAt: timestamp('completed_at', { withTimezone: true }).notNull().defaultNow(),
  durationSeconds: integer('duration_seconds').notNull(),
});

export const backRoutineLogs = pgTable('back_routine_logs', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id')
    .notNull()
    .references(() => authUsers.id, { onDelete: 'cascade' }),
  completedAt: timestamp('completed_at', { withTimezone: true }).notNull().defaultNow(),
  durationSeconds: integer('duration_seconds').notNull(),
});
