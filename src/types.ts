export type MuscleGroup = 'chest' | 'back' | 'legs' | 'shoulders' | 'arms' | 'core';

export type EquipmentType = 'barbell' | 'dumbbell' | 'machine' | 'bodyweight';

export type TrackingMode = 'reps' | 'seconds';

export type ExerciseStatus = 'approved' | 'caution' | 'paused';

export interface Exercise {
  id: string;
  name: string;
  muscleGroup: MuscleGroup;
  equipmentType: EquipmentType;
  trackingMode: TrackingMode;
  loadStep: number;
  defaultLoad: number | null;
  setupNote: string | null;
  breathingCue: string;
  status: ExerciseStatus;
  substituteIds: string[];
}

export interface TemplateItem {
  exerciseId: string;
  targetSets: number;
  targetValue: number;
  restSeconds: number;
}

export interface WorkoutTemplate {
  id: string;
  name: string;
  sortOrder: number;
  items: TemplateItem[];
}

export interface PostCheck {
  breathingOk: boolean;
  backOk: boolean;
  navelOk: boolean;
  dizziness: boolean;
}

export interface WorkoutSetLog {
  id?: string;
  workoutLogId?: string;
  exerciseId: string;
  setNumber: number;
  equipmentType: EquipmentType;
  trackingMode: TrackingMode;
  loadValue: number | null;
  value: number;
  completed: boolean;
}

export type SymptomType = 'abdominal_pressure' | 'hip_tingling' | 'dizziness' | 'back_pain';

export type SymptomSeverity = 1 | 2 | 3;

export interface SymptomLog {
  id: string;
  workoutLogId?: string;
  exerciseId: string;
  createdAt: string;
  type: SymptomType;
  severity: SymptomSeverity;
}

export interface WorkoutLog {
  id: string;
  templateId: string;
  templateName: string;
  startedAt: string;
  completedAt: string;
  durationSeconds: number;
  mealAt515: boolean | null;
  energyLevel: number | null;
  morningWeightKg: number | null;
  postCheck: PostCheck | null;
  note: string | null;
  sets: WorkoutSetLog[];
  symptoms?: SymptomLog[];
}

export interface PreCheckData {
  mealAt515: boolean | null;
  energyLevel: number | null;
  morningWeightKg: number | null;
}

export interface RecalledSet {
  setNumber: number;
  loadValue: number | null;
  value: number;
}

export type LastExercisePerformanceMap = Record<string, RecalledSet[]>;

export interface ActiveWorkoutExerciseState {
  id: string;
  exerciseId: string;
  restSeconds: number;
  sets: WorkoutSetLog[];
}

export interface ActiveWorkoutDraft {
  templateId: string;
  templateName: string;
  startedAt: string;
  currentIndex: number;
  activeExerciseItemId?: string;
  isPaused?: boolean;
  pausedAt?: number | null;
  accumulatedPausedMs?: number;
  pausedRestRemaining?: number | null;
  preCheck?: PreCheckData;
  exercises: ActiveWorkoutExerciseState[];
  symptoms?: Omit<SymptomLog, 'workoutLogId'>[];
}

export interface StretchLog {
  id: string;
  completedAt: string;
  durationSeconds: number;
}

export interface BackRoutineLog {
  id: string;
  completedAt: string;
  durationSeconds: number;
}

export type NavTab = 'today' | 'exercises' | 'history';
