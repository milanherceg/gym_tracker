import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import {
  backRoutineLogs,
  db,
  exercises,
  stretchLogs,
  templates,
  workoutLogs,
  workoutSets,
} from '@/db';
import {
  buildCatalogSummariesFromLogs,
  type ExerciseCatalogSummary,
} from '@/lib/analytics-shared';
import { ensureUserSeeded } from '@/lib/seed-user';
import type {
  BackRoutineLog,
  Exercise,
  LastExercisePerformanceMap,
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
  lastExercisePerformance: LastExercisePerformanceMap;
  exerciseSummaries: Record<string, ExerciseCatalogSummary>;
}

export async function getLastExercisePerformance(
  userId: string,
  exerciseIds: string[]
): Promise<LastExercisePerformanceMap> {
  const uniqueIds = Array.from(new Set(exerciseIds.filter(Boolean)));
  if (uniqueIds.length === 0) return {};

  const latestLogs = await db
    .selectDistinctOn([workoutSets.exerciseId], {
      exerciseId: workoutSets.exerciseId,
      workoutLogId: workoutSets.workoutLogId,
    })
    .from(workoutSets)
    .innerJoin(workoutLogs, eq(workoutSets.workoutLogId, workoutLogs.id))
    .where(
      and(
        eq(workoutSets.userId, userId),
        eq(workoutLogs.userId, userId),
        eq(workoutSets.completed, true),
        inArray(workoutSets.exerciseId, uniqueIds)
      )
    )
    .orderBy(
      asc(workoutSets.exerciseId),
      desc(workoutLogs.completedAt),
      desc(workoutLogs.id)
    );

  if (latestLogs.length === 0) return {};

  const latestLogMap = new Map<string, string>();
  const logIdSet = new Set<string>();
  for (const row of latestLogs) {
    latestLogMap.set(row.exerciseId, row.workoutLogId);
    logIdSet.add(row.workoutLogId);
  }

  const uniqueLogIds = Array.from(logIdSet);
  const matchedExerciseIds = Array.from(latestLogMap.keys());

  const setRows = await db
    .select({
      exerciseId: workoutSets.exerciseId,
      workoutLogId: workoutSets.workoutLogId,
      setNumber: workoutSets.setNumber,
      loadValue: workoutSets.loadValue,
      value: workoutSets.value,
    })
    .from(workoutSets)
    .where(
      and(
        eq(workoutSets.userId, userId),
        eq(workoutSets.completed, true),
        inArray(workoutSets.workoutLogId, uniqueLogIds),
        inArray(workoutSets.exerciseId, matchedExerciseIds)
      )
    )
    .orderBy(asc(workoutSets.setNumber));

  const result: LastExercisePerformanceMap = {};
  for (const row of setRows) {
    if (latestLogMap.get(row.exerciseId) !== row.workoutLogId) continue;
    const list = result[row.exerciseId] ?? [];
    list.push({
      setNumber: row.setNumber,
      loadValue: row.loadValue,
      value: row.value,
    });
    result[row.exerciseId] = list;
  }

  return result;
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

  const lastExercisePerformance = await getLastExercisePerformance(
    userId,
    exRows.map((e) => e.id)
  );

  const mappedExercises: Exercise[] = exRows.map((e) => ({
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
  }));

  const mappedLogs: WorkoutLog[] = logRows.map((l) => ({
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
  }));

  const exerciseSummaries = buildCatalogSummariesFromLogs(mappedExercises, mappedLogs);

  return {
    exercises: mappedExercises,
    templates: tplRows.map((t) => ({
      id: t.id,
      name: t.name,
      sortOrder: t.sortOrder,
      items: t.items ?? [],
    })),
    workoutLogs: mappedLogs,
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
    lastExercisePerformance,
    exerciseSummaries,
  };
}
