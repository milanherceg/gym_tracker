import { formatLoadDisplay, TRACKING_UNIT_LABELS } from '@/labels';
import type { Exercise, SymptomLog, WorkoutLog } from '@/types';

export interface ExerciseSessionPoint {
  workoutLogId: string;
  completedAt: string;
  shortDate: string;
  fullDate: string;
  metricValue: number;
  metricLabel: string;
  setsSummary: string;
  hasSymptom: boolean;
  symptoms: SymptomLog[];
}

export function getLocalDateKey(dateInput: Date | string): string {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatShortCroatianDate(iso: string): string {
  const d = new Date(iso);
  return new Intl.DateTimeFormat('hr-HR', {
    day: 'numeric',
    month: 'numeric',
  }).format(d);
}

/**
 * Counts how many completed workouts for `exerciseId` have occurred
 * without any logged symptom for `exerciseId` since the most recent symptom.
 */
export function getCleanSessionsSinceLastSymptom(
  exerciseId: string,
  workoutLogs: WorkoutLog[]
): number {
  const sorted = [...workoutLogs].sort(
    (a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime()
  );

  let cleanCount = 0;
  for (const log of sorted) {
    const hasSets = log.sets.some((s) => s.exerciseId === exerciseId && s.completed);
    const hasSymptom = Boolean(log.symptoms?.some((sym) => sym.exerciseId === exerciseId));

    if (!hasSets && !hasSymptom) continue;
    if (hasSymptom) break;
    cleanCount += 1;
  }

  return cleanCount;
}

/**
 * Builds the last `limit` (default 10) completed session data points for an exercise,
 * ordered chronologically (oldest -> newest) for charting.
 */
export function getExerciseProgressSessions(
  exercise: Exercise,
  workoutLogs: WorkoutLog[],
  limit = 10
): ExerciseSessionPoint[] {
  const sortedDesc = [...workoutLogs].sort(
    (a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime()
  );

  const points: ExerciseSessionPoint[] = [];

  for (const log of sortedDesc) {
    const completedSets = log.sets.filter(
      (s) => s.exerciseId === exercise.id && s.completed
    );
    if (completedSets.length === 0) continue;

    const unit = TRACKING_UNIT_LABELS[exercise.trackingMode];
    let metricValue = 0;
    let metricLabel = '';

    if (exercise.equipmentType === 'bodyweight') {
      metricValue = completedSets.reduce((sum, s) => sum + s.value, 0);
      metricLabel = `${metricValue} ${unit}`;
    } else {
      metricValue = Math.max(...completedSets.map((s) => s.loadValue ?? 0));
      const load = formatLoadDisplay(exercise.equipmentType, metricValue);
      metricLabel = load.secondary ? `${load.primary} (${load.secondary})` : load.primary;
    }

    const firstVal = completedSets[0].value;
    const allSameVal = completedSets.every((s) => s.value === firstVal);
    const setsSummary = allSameVal
      ? `${completedSets.length} × ${firstVal} ${unit}`
      : `${completedSets.length} serije (${completedSets.map((s) => s.value).join(', ')} ${unit})`;

    const exSymptoms = (log.symptoms ?? []).filter((sym) => sym.exerciseId === exercise.id);

    points.push({
      workoutLogId: log.id,
      completedAt: log.completedAt,
      shortDate: formatShortCroatianDate(log.completedAt),
      fullDate: new Intl.DateTimeFormat('hr-HR', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }).format(new Date(log.completedAt)),
      metricValue,
      metricLabel,
      setsSummary,
      hasSymptom: exSymptoms.length > 0,
      symptoms: exSymptoms,
    });

    if (points.length >= limit) break;
  }

  return points.reverse();
}

/**
 * Counts workouts completed in the current Monday–Sunday week.
 */
export function getWeeklyWorkoutCount(
  workoutLogs: Pick<WorkoutLog, 'completedAt'>[],
  referenceDate = new Date()
): number {
  const start = new Date(referenceDate);
  const day = start.getDay(); // 0 = Sun, 1 = Mon, ...
  const diffToMonday = day === 0 ? -6 : 1 - day;
  start.setDate(start.getDate() + diffToMonday);
  start.setHours(0, 0, 0, 0);

  const end = new Date(start);
  end.setDate(start.getDate() + 7);

  const startMs = start.getTime();
  const endMs = end.getTime();

  return workoutLogs.filter((log) => {
    const t = new Date(log.completedAt).getTime();
    return t >= startMs && t < endMs;
  }).length;
}
