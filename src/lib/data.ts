import { asc, desc, eq } from 'drizzle-orm';
import {
  backRoutineLogs,
  db,
  exercises,
  stretchLogs,
  templates,
  workoutLogs,
  workoutSets,
} from '@/db';
import { ensureUserSeeded } from '@/lib/seed-user';
import type {
  BackRoutineLog,
  Exercise,
  StretchLog,
  WorkoutLog,
  WorkoutSetLog,
  WorkoutTemplate,
} from '@/types';

export interface UserAppData {
  exercises: Exercise[];
  templates: WorkoutTemplate[];
  workoutLogs: WorkoutLog[];
  stretchLogs: StretchLog[];
  backRoutineLogs: BackRoutineLog[];
}

export async function loadUserAppData(userId: string): Promise<UserAppData> {
  await ensureUserSeeded(userId);

  const [exRows, tplRows, logRows, setRows, stretchRows, backRoutineRows] = await Promise.all([
    db.select().from(exercises).where(eq(exercises.userId, userId)).orderBy(asc(exercises.name)),
    db
      .select()
      .from(templates)
      .where(eq(templates.userId, userId))
      .orderBy(asc(templates.sortOrder), asc(templates.name)),
    db
      .select()
      .from(workoutLogs)
      .where(eq(workoutLogs.userId, userId))
      .orderBy(desc(workoutLogs.completedAt)),
    db
      .select()
      .from(workoutSets)
      .where(eq(workoutSets.userId, userId))
      .orderBy(asc(workoutSets.setNumber)),
    db
      .select()
      .from(stretchLogs)
      .where(eq(stretchLogs.userId, userId))
      .orderBy(desc(stretchLogs.completedAt)),
    db
      .select()
      .from(backRoutineLogs)
      .where(eq(backRoutineLogs.userId, userId))
      .orderBy(desc(backRoutineLogs.completedAt)),
  ]);

  const setsByLog = new Map<string, WorkoutSetLog[]>();
  for (const s of setRows) {
    const list = setsByLog.get(s.workoutLogId) ?? [];
    list.push({
      id: s.id,
      workoutLogId: s.workoutLogId,
      exerciseId: s.exerciseId,
      setNumber: s.setNumber,
      equipmentType: s.equipmentType,
      trackingMode: s.trackingMode,
      loadValue: s.loadValue,
      value: s.value,
      completed: s.completed,
    });
    setsByLog.set(s.workoutLogId, list);
  }

  return {
    exercises: exRows.map((e) => ({
      id: e.id,
      name: e.name,
      muscleGroup: e.muscleGroup,
      equipmentType: e.equipmentType,
      trackingMode: e.trackingMode,
      loadStep: e.loadStep,
      defaultLoad: e.defaultLoad,
      setupNote: e.setupNote,
      breathingCue: e.breathingCue,
      status: e.status,
      substituteIds: e.substituteIds ?? [],
    })),
    templates: tplRows.map((t) => ({
      id: t.id,
      name: t.name,
      sortOrder: t.sortOrder,
      items: t.items ?? [],
    })),
    workoutLogs: logRows.map((l) => ({
      id: l.id,
      templateId: l.templateId,
      templateName: l.templateName,
      startedAt: l.startedAt.toISOString(),
      completedAt: l.completedAt.toISOString(),
      durationSeconds: l.durationSeconds,
      mealAt515: l.mealAt515,
      energyLevel: l.energyLevel,
      morningWeightKg: l.morningWeightKg,
      postCheck: l.postCheck,
      note: l.note,
      sets: setsByLog.get(l.id) ?? [],
    })),
    stretchLogs: stretchRows.map((s) => ({
      id: s.id,
      completedAt: s.completedAt.toISOString(),
      durationSeconds: s.durationSeconds,
    })),
    backRoutineLogs: backRoutineRows.map((b) => ({
      id: b.id,
      completedAt: b.completedAt.toISOString(),
      durationSeconds: b.durationSeconds,
    })),
  };
}
