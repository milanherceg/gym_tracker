import type { Exercise, TrackingMode, WorkoutLog } from '@/types';

export type AnalyticsTimeframe = '1m' | '3m' | 'all';

export type AnalyticsMetric = 'maxLoad' | 'volume' | 'reps' | 'seconds';

export interface ExerciseAnalyticsSet {
  setNumber: number;
  loadValue: number | null;
  reps: number;
  durationSeconds: number;
}

export interface ExerciseAnalyticsSession {
  workoutId: string;
  templateName: string;
  completedAt: string;
  sets: ExerciseAnalyticsSet[];
  maxLoad: number;
  totalReps: number;
  totalSeconds: number;
  totalVolume: number;
  bestSet: ExerciseAnalyticsSet | null;
  isLoadPR: boolean;
  isVolumePR: boolean;
}

export interface ExerciseAnalyticsData {
  exerciseId: string;
  sessions: ExerciseAnalyticsSession[];
}

export interface ExerciseCatalogSummary {
  exerciseId: string;
  sessionCount: number;
  lastDate: string | null;
  lastLoad: number | null;
  lastReps: number | null;
  lastTotalReps: number;
  lastTotalSeconds: number;
  lastTotalVolume: number;
  prevLoad: number | null;
  prevReps: number | null;
  prevTotalReps: number | null;
  prevTotalSeconds: number | null;
  prevTotalVolume: number | null;
  sparkline: number[];
}

export interface RawAnalyticsSessionInput {
  workoutId: string;
  templateName: string;
  completedAt: string;
  sets: Array<{
    setNumber: number;
    loadValue: number | null;
    value: number;
    trackingMode: TrackingMode;
  }>;
}

export function buildExerciseAnalyticsFromRows(
  exercise: Pick<Exercise, 'id' | 'equipmentType' | 'trackingMode'>,
  rawSessions: RawAnalyticsSessionInput[]
): ExerciseAnalyticsData {
  const isBodyweight = exercise.equipmentType === 'bodyweight';
  const isTimed = exercise.trackingMode === 'seconds';

  const sortedSessions = [...rawSessions].sort((a, b) => {
    const diff = new Date(a.completedAt).getTime() - new Date(b.completedAt).getTime();
    if (diff !== 0) return diff;
    return a.workoutId.localeCompare(b.workoutId);
  });

  let runningMaxLoad = 0;
  let runningMaxVolume = 0;
  let runningMaxBodyweightPerf = 0;
  let hasBaseline = false;

  const sessions: ExerciseAnalyticsSession[] = [];

  for (const raw of sortedSessions) {
    if (raw.sets.length === 0) continue;

    const orderedSets = [...raw.sets].sort((a, b) => a.setNumber - b.setNumber);
    const sets: ExerciseAnalyticsSet[] = orderedSets.map((s) => ({
      setNumber: s.setNumber,
      loadValue: isBodyweight ? null : s.loadValue,
      reps: s.trackingMode === 'reps' ? s.value : 0,
      durationSeconds: s.trackingMode === 'seconds' ? s.value : 0,
    }));

    const maxLoad = isBodyweight
      ? 0
      : Math.max(...sets.map((s) => s.loadValue ?? 0));

    const totalReps = sets.reduce((sum, s) => sum + s.reps, 0);
    const totalSeconds = sets.reduce((sum, s) => sum + s.durationSeconds, 0);

    const totalVolume =
      isBodyweight || isTimed
        ? 0
        : Number(
            sets
              .reduce((sum, s) => sum + (s.loadValue ?? 0) * s.reps, 0)
              .toFixed(2)
          );

    let bestSet: ExerciseAnalyticsSet | null = null;
    for (const s of sets) {
      if (!bestSet) {
        bestSet = s;
        continue;
      }
      if (isBodyweight) {
        const curScore = isTimed ? s.durationSeconds : s.reps;
        const bestScore = isTimed ? bestSet.durationSeconds : bestSet.reps;
        if (curScore > bestScore) {
          bestSet = s;
        }
      } else {
        const curLoad = s.loadValue ?? 0;
        const bestLoad = bestSet.loadValue ?? 0;
        const curPerf = isTimed ? s.durationSeconds : s.reps;
        const bestPerf = isTimed ? bestSet.durationSeconds : bestSet.reps;
        if (curLoad > bestLoad || (curLoad === bestLoad && curPerf > bestPerf)) {
          bestSet = s;
        }
      }
    }

    let isLoadPR = false;
    let isVolumePR = false;

    if (!hasBaseline) {
      hasBaseline = true;
      runningMaxLoad = maxLoad;
      runningMaxVolume = totalVolume;
      runningMaxBodyweightPerf = isTimed ? totalSeconds : totalReps;
    } else if (isBodyweight) {
      const perf = isTimed ? totalSeconds : totalReps;
      isVolumePR = perf > 0 && perf >= runningMaxBodyweightPerf;
      runningMaxBodyweightPerf = Math.max(runningMaxBodyweightPerf, perf);
    } else {
      isLoadPR = maxLoad > 0 && maxLoad >= runningMaxLoad;
      isVolumePR = !isTimed && totalVolume > 0 && totalVolume >= runningMaxVolume;
      runningMaxLoad = Math.max(runningMaxLoad, maxLoad);
      runningMaxVolume = Math.max(runningMaxVolume, totalVolume);
    }

    sessions.push({
      workoutId: raw.workoutId,
      templateName: raw.templateName,
      completedAt: raw.completedAt,
      sets,
      maxLoad,
      totalReps,
      totalSeconds,
      totalVolume,
      bestSet,
      isLoadPR,
      isVolumePR,
    });
  }

  return {
    exerciseId: exercise.id,
    sessions,
  };
}

export function buildExerciseAnalyticsFromLogs(
  exercise: Pick<Exercise, 'id' | 'equipmentType' | 'trackingMode'>,
  workoutLogs: WorkoutLog[]
): ExerciseAnalyticsData {
  const rawSessions: RawAnalyticsSessionInput[] = [];

  for (const log of workoutLogs) {
    const completedSets = log.sets.filter(
      (s) => s.exerciseId === exercise.id && s.completed
    );
    if (completedSets.length === 0) continue;

    rawSessions.push({
      workoutId: log.id,
      templateName: log.templateName,
      completedAt: log.completedAt,
      sets: completedSets.map((s) => ({
        setNumber: s.setNumber,
        loadValue: s.loadValue,
        value: s.value,
        trackingMode: s.trackingMode,
      })),
    });
  }

  return buildExerciseAnalyticsFromRows(exercise, rawSessions);
}

export function buildCatalogSummariesFromAnalytics(
  exercise: Pick<Exercise, 'id' | 'equipmentType' | 'trackingMode'>,
  analytics: ExerciseAnalyticsData
): ExerciseCatalogSummary {
  const sessions = analytics.sessions;
  const count = sessions.length;

  if (count === 0) {
    return {
      exerciseId: exercise.id,
      sessionCount: 0,
      lastDate: null,
      lastLoad: null,
      lastReps: null,
      lastTotalReps: 0,
      lastTotalSeconds: 0,
      lastTotalVolume: 0,
      prevLoad: null,
      prevReps: null,
      prevTotalReps: null,
      prevTotalSeconds: null,
      prevTotalVolume: null,
      sparkline: [],
    };
  }

  const isBodyweight = exercise.equipmentType === 'bodyweight';
  const isTimed = exercise.trackingMode === 'seconds';

  const last = sessions[count - 1];
  const prev = count >= 2 ? sessions[count - 2] : null;

  const lastBestVal = last.bestSet
    ? isTimed
      ? last.bestSet.durationSeconds
      : last.bestSet.reps
    : null;
  const prevBestVal = prev?.bestSet
    ? isTimed
      ? prev.bestSet.durationSeconds
      : prev.bestSet.reps
    : null;

  const sparkline = sessions.slice(-5).map((s) => {
    if (isBodyweight) {
      return isTimed ? s.totalSeconds : s.totalReps;
    }
    return s.maxLoad;
  });

  return {
    exerciseId: exercise.id,
    sessionCount: count,
    lastDate: last.completedAt,
    lastLoad: isBodyweight ? null : last.maxLoad,
    lastReps: lastBestVal,
    lastTotalReps: last.totalReps,
    lastTotalSeconds: last.totalSeconds,
    lastTotalVolume: last.totalVolume,
    prevLoad: prev ? (isBodyweight ? null : prev.maxLoad) : null,
    prevReps: prevBestVal,
    prevTotalReps: prev ? prev.totalReps : null,
    prevTotalSeconds: prev ? prev.totalSeconds : null,
    prevTotalVolume: prev ? prev.totalVolume : null,
    sparkline,
  };
}

export function buildCatalogSummariesFromLogs(
  exercises: Pick<Exercise, 'id' | 'equipmentType' | 'trackingMode'>[],
  workoutLogs: WorkoutLog[]
): Record<string, ExerciseCatalogSummary> {
  const result: Record<string, ExerciseCatalogSummary> = {};

  for (const ex of exercises) {
    const analytics = buildExerciseAnalyticsFromLogs(ex, workoutLogs);
    result[ex.id] = buildCatalogSummariesFromAnalytics(ex, analytics);
  }

  return result;
}

export function filterSessionsByTimeframe(
  sessions: ExerciseAnalyticsSession[],
  timeframe: AnalyticsTimeframe,
  now = new Date()
): ExerciseAnalyticsSession[] {
  if (timeframe === 'all') return sessions;
  const days = timeframe === '1m' ? 30 : 90;
  const cutoffMs = now.getTime() - days * 24 * 60 * 60 * 1000;
  return sessions.filter((s) => new Date(s.completedAt).getTime() >= cutoffMs);
}
