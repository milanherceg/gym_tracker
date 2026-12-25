import { asc, desc, eq } from 'drizzle-orm';
import { db, exercises, stretchLogs, symptomLogs, templates, workoutLogs, workoutSets } from '@/db';
import { ensureUserSeeded } from '@/lib/seed-user';
import type {
  Exercise,
  StretchLog,
  SymptomLog,
  WorkoutLog,
  WorkoutSetLog,
  WorkoutTemplate,
} from '@/types';

export interface UserAppData {
  exercises: Exercise[];
  templates: WorkoutTemplate[];
  workoutLogs: WorkoutLog[];
  stretchLogs: StretchLog[];
}

export async function loadUserAppData(userId: string): Promise<UserAppData> {
  await ensureUserSeeded(userId);

  const [exRows, tplRows, logRows, setRows, symRows, stretchRows] = await Promise.all([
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
      .from(symptomLogs)
      .where(eq(symptomLogs.userId, userId))
      .orderBy(asc(symptomLogs.createdAt)),
    db
      .select()
      .from(stretchLogs)
      .where(eq(stretchLogs.userId, userId))
      .orderBy(desc(stretchLogs.completedAt)),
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

  const symptomsByLog = new Map<string, SymptomLog[]>();
  for (const sym of symRows) {
    const list = symptomsByLog.get(sym.workoutLogId) ?? [];
    list.push({
      id: sym.id,
      workoutLogId: sym.workoutLogId,
      exerciseId: sym.exerciseId,
      createdAt: sym.createdAt.toISOString(),
      type: sym.type,
      severity: sym.severity,
    });
    symptomsByLog.set(sym.workoutLogId, list);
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
      symptoms: symptomsByLog.get(l.id) ?? [],
    })),
    stretchLogs: stretchRows.map((s) => ({
      id: s.id,
      completedAt: s.completedAt.toISOString(),
      durationSeconds: s.durationSeconds,
    })),
  };
}
