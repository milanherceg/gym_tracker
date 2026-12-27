import { and, asc, eq } from 'drizzle-orm';
import { db, exercises, workoutLogs, workoutSets } from '@/db';
import {
  buildCatalogSummariesFromAnalytics,
  buildExerciseAnalyticsFromRows,
  type ExerciseAnalyticsData,
  type ExerciseCatalogSummary,
  type RawAnalyticsSessionInput,
} from '@/lib/analytics-shared';

/**
 * Returns chronological progression history for a single exercise,
 * strictly scoped to the authenticated user.
 */
export async function getExerciseAnalytics(
  userId: string,
  exerciseId: string
): Promise<ExerciseAnalyticsData | null> {
  const [exercise] = await db
    .select({
      id: exercises.id,
      equipmentType: exercises.equipmentType,
      trackingMode: exercises.trackingMode,
    })
    .from(exercises)
    .where(and(eq(exercises.userId, userId), eq(exercises.id, exerciseId)))
    .limit(1);

  if (!exercise) return null;

  const rows = await db
    .select({
      workoutLogId: workoutSets.workoutLogId,
      templateName: workoutLogs.templateName,
      completedAt: workoutLogs.completedAt,
      setNumber: workoutSets.setNumber,
      loadValue: workoutSets.loadValue,
      value: workoutSets.value,
      trackingMode: workoutSets.trackingMode,
    })
    .from(workoutSets)
    .innerJoin(workoutLogs, eq(workoutSets.workoutLogId, workoutLogs.id))
    .where(
      and(
        eq(workoutSets.userId, userId),
        eq(workoutLogs.userId, userId),
        eq(workoutSets.exerciseId, exerciseId),
        eq(workoutSets.completed, true)
      )
    )
    .orderBy(
      asc(workoutLogs.completedAt),
      asc(workoutLogs.id),
      asc(workoutSets.setNumber)
    );

  const grouped = new Map<string, RawAnalyticsSessionInput>();

  for (const row of rows) {
    let session = grouped.get(row.workoutLogId);
    if (!session) {
      session = {
        workoutId: row.workoutLogId,
        templateName: row.templateName,
        completedAt: row.completedAt.toISOString(),
        sets: [],
      };
      grouped.set(row.workoutLogId, session);
    }
    session.sets.push({
      setNumber: row.setNumber,
      loadValue: row.loadValue,
      value: row.value,
      trackingMode: row.trackingMode,
    });
  }

  return buildExerciseAnalyticsFromRows(exercise, Array.from(grouped.values()));
}

/**
 * Lightweight summary query for the exercise catalog list and history quick-access strip.
 * Returns session counts, latest/previous values, and last 5 sparkline points per exercise.
 */
export async function getCatalogExerciseSummaries(
  userId: string
): Promise<Record<string, ExerciseCatalogSummary>> {
  const [exRows, setRows] = await Promise.all([
    db
      .select({
        id: exercises.id,
        equipmentType: exercises.equipmentType,
        trackingMode: exercises.trackingMode,
      })
      .from(exercises)
      .where(eq(exercises.userId, userId)),
    db
      .select({
        exerciseId: workoutSets.exerciseId,
        workoutLogId: workoutSets.workoutLogId,
        templateName: workoutLogs.templateName,
        completedAt: workoutLogs.completedAt,
        setNumber: workoutSets.setNumber,
        loadValue: workoutSets.loadValue,
        value: workoutSets.value,
        trackingMode: workoutSets.trackingMode,
      })
      .from(workoutSets)
      .innerJoin(workoutLogs, eq(workoutSets.workoutLogId, workoutLogs.id))
      .where(
        and(
          eq(workoutSets.userId, userId),
          eq(workoutLogs.userId, userId),
          eq(workoutSets.completed, true)
        )
      )
      .orderBy(
        asc(workoutLogs.completedAt),
        asc(workoutLogs.id),
        asc(workoutSets.setNumber)
      ),
  ]);

  const byExercise = new Map<string, Map<string, RawAnalyticsSessionInput>>();

  for (const row of setRows) {
    let sessionMap = byExercise.get(row.exerciseId);
    if (!sessionMap) {
      sessionMap = new Map<string, RawAnalyticsSessionInput>();
      byExercise.set(row.exerciseId, sessionMap);
    }
    let session = sessionMap.get(row.workoutLogId);
    if (!session) {
      session = {
        workoutId: row.workoutLogId,
        templateName: row.templateName,
        completedAt: row.completedAt.toISOString(),
        sets: [],
      };
      sessionMap.set(row.workoutLogId, session);
    }
    session.sets.push({
      setNumber: row.setNumber,
      loadValue: row.loadValue,
      value: row.value,
      trackingMode: row.trackingMode,
    });
  }

  const result: Record<string, ExerciseCatalogSummary> = {};

  for (const ex of exRows) {
    const sessionMap = byExercise.get(ex.id);
    const analytics = buildExerciseAnalyticsFromRows(
      ex,
      sessionMap ? Array.from(sessionMap.values()) : []
    );
    result[ex.id] = buildCatalogSummariesFromAnalytics(ex, analytics);
  }

  return result;
}
