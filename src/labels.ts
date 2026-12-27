import type {
  EquipmentType,
  Exercise,
  ExerciseStatus,
  MuscleGroup,
  SymptomSeverity,
  SymptomType,
  TrackingMode,
} from './types';

export const BILATERAL_DUMBBELL_EXERCISE_IDS = new Set<string>(['ex_biceps_curl']);

export function isBilateralSimultaneousExercise(
  exercise?: Pick<Exercise, 'id' | 'name'> | null
): boolean {
  if (!exercise) return false;
  return (
    BILATERAL_DUMBBELL_EXERCISE_IDS.has(exercise.id) ||
    exercise.name.toLowerCase().includes('obje ruke')
  );
}

export const MUSCLE_GROUP_LABELS: Record<MuscleGroup, string> = {
  chest: 'Prsa',
  back: 'Leđa',
  legs: 'Noge',
  shoulders: 'Ramena',
  arms: 'Ruke',
  core: 'Trup',
};

export const MUSCLE_GROUPS: MuscleGroup[] = [
  'chest',
  'back',
  'legs',
  'shoulders',
  'arms',
  'core',
];

export const EQUIPMENT_LABELS: Record<EquipmentType, string> = {
  barbell: 'Šipka',
  dumbbell: 'Bučice',
  machine: 'Sprava',
  bodyweight: 'Vlastita težina',
};

export const TRACKING_MODE_LABELS: Record<TrackingMode, string> = {
  reps: 'Ponavljanja (pon.)',
  seconds: 'Vrijeme (sek.)',
};

export const TRACKING_UNIT_LABELS: Record<TrackingMode, string> = {
  reps: 'pon.',
  seconds: 'sek.',
};

export const STATUS_LABELS: Record<ExerciseStatus, string> = {
  approved: 'Odobrene',
  caution: 'Na oprezu',
  paused: 'Pauzirane',
};

export const STATUS_BADGE_LABELS: Record<ExerciseStatus, string> = {
  approved: 'Odobreno',
  caution: 'Oprez',
  paused: 'Pauzirano',
};

export const SYMPTOM_TYPE_LABELS: Record<SymptomType, string> = {
  abdominal_pressure: 'Pritisak u trbuhu',
  hip_tingling: 'Trnci (kuk/noga)',
  dizziness: 'Vrtoglavica',
  back_pain: 'Bol u leđima',
};

export const SYMPTOM_SEVERITY_LABELS: Record<SymptomSeverity, string> = {
  1: 'Blago',
  2: 'Umjereno',
  3: 'Stani',
};

export function formatLoadDisplay(
  equipmentType: EquipmentType,
  loadValue: number | null,
  options?: { bilateral?: boolean }
): { primary: string; secondary?: string } {
  if (equipmentType === 'bodyweight') {
    return { primary: 'Vlastita težina' };
  }
  const value = loadValue ?? 0;
  const formatted = Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2)));
  if (equipmentType === 'barbell') {
    return { primary: `${formatted} kg` };
  }
  if (equipmentType === 'dumbbell') {
    return {
      primary: `${formatted} kg`,
      secondary: options?.bilateral ? 'obje ruke' : 'po ruci',
    };
  }
  return { primary: `${formatted} kg` };
}

export function formatExerciseMetaTags(
  exercise: Pick<Exercise, 'id' | 'name' | 'muscleGroup' | 'equipmentType'>
): string {
  const muscle = MUSCLE_GROUP_LABELS[exercise.muscleGroup];
  if (isBilateralSimultaneousExercise(exercise)) {
    return `${muscle} • Obje ruke istovremeno`;
  }
  return `${muscle} • ${EQUIPMENT_LABELS[exercise.equipmentType]}`;
}

export function formatPreviousSetReference(
  equipmentType: EquipmentType,
  trackingMode: TrackingMode,
  loadValue: number | null,
  value: number
): string {
  const unit = TRACKING_UNIT_LABELS[trackingMode];
  if (equipmentType === 'bodyweight') {
    return `Prošli put: ${value} ${unit}`;
  }
  const load = formatLoadDisplay(equipmentType, loadValue);
  if (trackingMode === 'seconds') {
    return `Prošli put: ${load.primary} × ${value} ${unit}`;
  }
  if (equipmentType === 'dumbbell') {
    return `Prošli put: ${load.primary} (${load.secondary}) × ${value}`;
  }
  return `Prošli put: ${load.primary} × ${value}`;
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    return `${hrs}h ${String(remMins).padStart(2, '0')}m`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatCroatianDate(iso: string): string {
  const date = new Date(iso);
  return new Intl.DateTimeFormat('hr-HR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}
