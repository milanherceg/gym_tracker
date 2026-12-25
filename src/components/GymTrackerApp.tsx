'use client';

import { useEffect, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Dumbbell,
  History,
  Lock,
  LogOut,
  Wind,
} from 'lucide-react';
import {
  clearExerciseCautionAction,
  deleteExerciseAction,
  deleteTemplateAction,
  importBackupAction,
  saveStretchLogAction,
  saveWorkoutAction,
  signOutAction,
  upsertExerciseAction,
  upsertTemplateAction,
  type BackupPayload,
} from '@/app/actions';
import { ActiveWorkoutView } from '@/components/ActiveWorkoutView';
import { ExerciseProgressDialog } from '@/components/ExerciseProgressDialog';
import { ExercisesView } from '@/components/ExercisesView';
import { HistoryView } from '@/components/HistoryView';
import {
  getStoredPin,
  PinLockScreen,
  PinSettingsDialog,
  setStoredPin,
} from '@/components/PinGate';
import { StretchPlayerView } from '@/components/StretchPlayerView';
import { TodayView } from '@/components/TodayView';
import { Button } from '@/components/ui/button';
import { formatDuration } from '@/labels';
import { unlockStretchAudio } from '@/lib/stretch-audio';
import type {
  ActiveWorkoutDraft,
  Exercise,
  NavTab,
  PostCheck,
  PreCheckData,
  StretchLog,
  WorkoutLog,
  WorkoutTemplate,
} from '@/types';

interface GymTrackerAppProps {
  userId: string;
  userEmail: string;
  initialExercises: Exercise[];
  initialTemplates: WorkoutTemplate[];
  initialWorkoutLogs: WorkoutLog[];
  initialStretchLogs: StretchLog[];
}

const DRAFT_KEY_PREFIX = 'sg_active_workout_v1_';

export function GymTrackerApp({
  userId,
  userEmail,
  initialExercises,
  initialTemplates,
  initialWorkoutLogs,
  initialStretchLogs,
}: GymTrackerAppProps) {
  const [tab, setTab] = useState<NavTab>('today');
  const [exercises, setExercises] = useState<Exercise[]>(initialExercises);
  const [templates, setTemplates] = useState<WorkoutTemplate[]>(initialTemplates);
  const [workoutLogs, setWorkoutLogs] = useState<WorkoutLog[]>(initialWorkoutLogs);
  const [stretchLogs, setStretchLogs] = useState<StretchLog[]>(initialStretchLogs);

  // Sync with server props on revalidation
  useEffect(() => {
    setExercises(initialExercises);
  }, [initialExercises]);

  useEffect(() => {
    setTemplates(initialTemplates);
  }, [initialTemplates]);

  useEffect(() => {
    setWorkoutLogs(initialWorkoutLogs);
  }, [initialWorkoutLogs]);

  useEffect(() => {
    setStretchLogs(initialStretchLogs);
  }, [initialStretchLogs]);

  // PIN gate state
  const [storedPin, setPinState] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [pinDialogOpen, setPinDialogOpen] = useState(false);
  const [progressExerciseId, setProgressExerciseId] = useState<string | null>(null);

  // LocalStorage workout draft
  const draftKey = `${DRAFT_KEY_PREFIX}${userId}`;
  const [draft, setDraft] = useState<ActiveWorkoutDraft | null>(null);
  const [inFocusMode, setInFocusMode] = useState(false);
  const [inStretchMode, setInStretchMode] = useState(false);
  const [completedWorkoutSummary, setCompletedWorkoutSummary] = useState<{
    templateName: string;
    durationSeconds: number;
  } | null>(null);

  useEffect(() => {
    const pin = getStoredPin(userId);
    if (pin) {
      setPinState(pin);
      setLocked(true);
    }

    try {
      const raw = window.localStorage.getItem(draftKey);
      if (raw) {
        const parsed = JSON.parse(raw) as ActiveWorkoutDraft;
        if (parsed && Array.isArray(parsed.exercises) && parsed.exercises.length > 0) {
          setDraft(parsed);
        }
      }
    } catch {
      // Ignore corrupt draft
    }
  }, [userId, draftKey]);

  function persistDraft(next: ActiveWorkoutDraft | null) {
    setDraft(next);
    try {
      if (next) {
        window.localStorage.setItem(draftKey, JSON.stringify(next));
      } else {
        window.localStorage.removeItem(draftKey);
      }
    } catch {
      // Ignore storage quota errors
    }
  }

  function handleStartWorkout(template: WorkoutTemplate, preCheck: PreCheckData) {
    const exerciseMap = new Map(exercises.map((e) => [e.id, e]));

    // Find last completed set per exercise for pre-filling load/value
    const lastSetByExercise = new Map<string, { loadValue: number | null; value: number }>();
    for (const log of workoutLogs) {
      for (const s of log.sets) {
        if (s.completed && !lastSetByExercise.has(s.exerciseId)) {
          lastSetByExercise.set(s.exerciseId, {
            loadValue: s.loadValue,
            value: s.value,
          });
        }
      }
    }

    const newDraft: ActiveWorkoutDraft = {
      templateId: template.id,
      templateName: template.name,
      startedAt: new Date().toISOString(),
      currentIndex: 0,
      preCheck,
      symptoms: [],
      exercises: template.items.map((item) => {
        const ex = exerciseMap.get(item.exerciseId);
        const eqType = ex?.equipmentType ?? 'machine';
        const trackingMode = ex?.trackingMode ?? 'reps';
        const prev = lastSetByExercise.get(item.exerciseId);
        const initialLoad =
          eqType === 'bodyweight'
            ? null
            : (prev?.loadValue ?? ex?.defaultLoad ?? 0);
        const initialValue = prev?.value ?? item.targetValue;

        return {
          exerciseId: item.exerciseId,
          restSeconds: item.restSeconds,
          sets: Array.from({ length: item.targetSets }, (_, i) => ({
            exerciseId: item.exerciseId,
            setNumber: i + 1,
            equipmentType: eqType,
            trackingMode,
            loadValue: initialLoad,
            value: initialValue,
            completed: false,
          })),
        };
      }),
    };

    persistDraft(newDraft);
    setInFocusMode(true);
  }

  async function handleFinishWorkout(postCheck: PostCheck, note: string) {
    if (!draft) return;
    const completedAt = new Date().toISOString();
    const durationSeconds = Math.max(
      1,
      Math.floor((Date.now() - new Date(draft.startedAt).getTime()) / 1000)
    );
    const allSets = draft.exercises.flatMap((ex) => ex.sets);

    const { id, flaggedExerciseIds } = await saveWorkoutAction({
      templateId: draft.templateId,
      templateName: draft.templateName,
      startedAt: draft.startedAt,
      completedAt,
      durationSeconds,
      mealAt515: draft.preCheck.mealAt515,
      energyLevel: draft.preCheck.energyLevel,
      morningWeightKg: draft.preCheck.morningWeightKg,
      postCheck,
      note: note.trim() || null,
      sets: allSets,
      symptoms: draft.symptoms,
    });

    if (flaggedExerciseIds.length > 0) {
      const flaggedSet = new Set(flaggedExerciseIds);
      setExercises((prev) =>
        prev.map((ex) =>
          flaggedSet.has(ex.id) && ex.status === 'approved'
            ? { ...ex, status: 'caution' }
            : ex
        )
      );
    }

    const newLog: WorkoutLog = {
      id,
      templateId: draft.templateId,
      templateName: draft.templateName,
      startedAt: draft.startedAt,
      completedAt,
      durationSeconds,
      mealAt515: draft.preCheck.mealAt515,
      energyLevel: draft.preCheck.energyLevel,
      morningWeightKg: draft.preCheck.morningWeightKg,
      postCheck,
      note: note.trim() || null,
      sets: allSets,
      symptoms: draft.symptoms.map((s) => ({ ...s, workoutLogId: id })),
    };

    setWorkoutLogs((prev) => [newLog, ...prev]);
    persistDraft(null);
    setInFocusMode(false);
    setCompletedWorkoutSummary({
      templateName: newLog.templateName,
      durationSeconds: newLog.durationSeconds,
    });
  }

  function handleSavePin(pin: string | null) {
    setStoredPin(userId, pin);
    setPinState(pin);
  }

  if (locked && storedPin) {
    return (
      <PinLockScreen
        expectedPin={storedPin}
        onUnlock={() => setLocked(false)}
        onSignOut={() => signOutAction()}
      />
    );
  }

  // Focus Mode hides bottom nav
  if (inStretchMode) {
    return (
      <StretchPlayerView
        onCompleteRoutine={async (durationSeconds) => {
          const saved = await saveStretchLogAction(durationSeconds);
          setStretchLogs((prev) => [saved, ...prev]);
        }}
        onExit={() => {
          setInStretchMode(false);
          setTab('today');
        }}
      />
    );
  }

  if (inFocusMode && draft) {
    return (
      <ActiveWorkoutView
        draft={draft}
        exercises={exercises}
        workoutLogs={workoutLogs}
        onUpdateDraft={(next) => persistDraft(next)}
        onFinishWorkout={handleFinishWorkout}
        onCancelWorkout={() => {
          persistDraft(null);
          setInFocusMode(false);
        }}
      />
    );
  }

  if (completedWorkoutSummary) {
    return (
      <div
        className="flex min-h-dvh flex-col items-center justify-center bg-zinc-950 px-5 text-center"
        style={{
          paddingTop: 'calc(env(safe-area-inset-top) + 24px)',
          paddingBottom: 'calc(env(safe-area-inset-bottom) + 24px)',
        }}
      >
        <div className="w-full max-w-sm space-y-6">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full border border-emerald-500/40 bg-emerald-500/15">
            <CheckCircle2 className="h-10 w-10 text-emerald-400" />
          </div>

          <div className="space-y-2">
            <h2 className="text-2xl font-bold text-zinc-50">
              Trening spremljen ✓
            </h2>
            <p className="text-base font-medium text-zinc-200">
              {completedWorkoutSummary.templateName}
            </p>
            <p className="text-xs tabular-nums text-zinc-400">
              Trajanje: {formatDuration(completedWorkoutSummary.durationSeconds)}
            </p>
          </div>

          <div className="space-y-3 pt-2">
            <Button
              size="lg"
              variant="secondary"
              className="w-full"
              onClick={() => {
                unlockStretchAudio();
                setCompletedWorkoutSummary(null);
                setInStretchMode(true);
              }}
            >
              <Wind className="h-4 w-4 text-emerald-400" />
              Odradi istezanje (6 min)
            </Button>

            <Button
              size="lg"
              className="w-full"
              onClick={() => {
                setCompletedWorkoutSummary(null);
                setTab('today');
              }}
            >
              Povratak na Danas
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col">
      {/* Top App Header */}
      <header
        className="fixed top-0 left-1/2 z-40 flex w-full max-w-md -translate-x-1/2 items-center justify-between border-b border-zinc-800/80 bg-zinc-950/90 px-4 pb-3 backdrop-blur-md"
        style={{ paddingTop: 'calc(env(safe-area-inset-top) + 12px)' }}
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-500/30 bg-zinc-900/75">
            <Dumbbell className="h-4.5 w-4.5 -rotate-45 text-emerald-400" />
          </div>
          <div>
            <h1 className="text-sm font-bold leading-tight text-zinc-50">
              Gym
            </h1>
            <p className="max-w-[170px] truncate text-[11px] text-zinc-400">
              {userEmail}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setPinDialogOpen(true)}
            aria-label="Postavke PIN-a"
            className={`flex h-10 w-10 items-center justify-center rounded-xl border transition-transform active:scale-[0.98] ${
              storedPin
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                : 'border-zinc-800/70 bg-zinc-900/75 text-zinc-400'
            }`}
          >
            <Lock className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => signOutAction()}
            aria-label="Odjava"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-800/70 bg-zinc-900/75 text-zinc-400 transition-transform hover:text-zinc-100 active:scale-[0.98]"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main
        className="flex-1 px-4"
        style={{ paddingTop: 'calc(env(safe-area-inset-top) + 76px)' }}
      >
        {tab === 'today' && (
          <TodayView
            templates={templates}
            exercises={exercises}
            workoutLogs={workoutLogs}
            draft={draft}
            onStartWorkout={handleStartWorkout}
            onResumeDraft={() => setInFocusMode(true)}
            onDiscardDraft={() => persistDraft(null)}
            onStartStretch={() => {
              unlockStretchAudio();
              setInStretchMode(true);
            }}
            onSaveTemplate={async (tpl) => {
              await upsertTemplateAction(tpl);
              setTemplates((prev) => {
                const exists = prev.some((t) => t.id === tpl.id);
                return exists
                  ? prev.map((t) => (t.id === tpl.id ? tpl : t))
                  : [...prev, tpl];
              });
            }}
            onDeleteTemplate={async (tplId) => {
              await deleteTemplateAction(tplId);
              setTemplates((prev) => prev.filter((t) => t.id !== tplId));
            }}
          />
        )}

        {tab === 'exercises' && (
          <ExercisesView
            exercises={exercises}
            onOpenProgress={(ex) => setProgressExerciseId(ex.id)}
            onSaveExercise={async (ex) => {
              await upsertExerciseAction(ex);
              setExercises((prev) => {
                const exists = prev.some((e) => e.id === ex.id);
                return exists
                  ? prev.map((e) => (e.id === ex.id ? ex : e))
                  : [...prev, ex];
              });
            }}
            onDeleteExercise={async (exId) => {
              await deleteExerciseAction(exId);
              setExercises((prev) => prev.filter((e) => e.id !== exId));
            }}
          />
        )}

        {tab === 'history' && (
          <HistoryView
            workoutLogs={workoutLogs}
            stretchLogs={stretchLogs}
            exercises={exercises}
            templates={templates}
            onOpenProgress={(ex) => setProgressExerciseId(ex.id)}
            onImportBackup={async (payload: BackupPayload) => {
              return await importBackupAction(payload);
            }}
          />
        )}
      </main>

      {/* Bottom Navigation */}
      <nav
        aria-label="Glavna navigacija"
        className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-md border-t border-zinc-800 bg-zinc-950/95 px-2 backdrop-blur-md"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}
      >
        <div className="grid grid-cols-3">
          {[
            { id: 'today' as const, label: 'Danas', icon: CalendarDays },
            { id: 'exercises' as const, label: 'Vježbe', icon: Dumbbell },
            { id: 'history' as const, label: 'Povijest', icon: History },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex min-h-[60px] flex-col items-center justify-center gap-1 text-xs font-semibold transition-colors ${
                  active ? 'text-emerald-400' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <PinSettingsDialog
        open={pinDialogOpen}
        onOpenChange={setPinDialogOpen}
        hasPin={Boolean(storedPin)}
        onSavePin={handleSavePin}
      />

      <ExerciseProgressDialog
        exercise={exercises.find((e) => e.id === progressExerciseId) ?? null}
        workoutLogs={workoutLogs}
        onClose={() => setProgressExerciseId(null)}
        onClearCaution={async (exId) => {
          await clearExerciseCautionAction(exId);
          setExercises((prev) =>
            prev.map((e) => (e.id === exId ? { ...e, status: 'approved' } : e))
          );
        }}
      />
    </div>
  );
}
