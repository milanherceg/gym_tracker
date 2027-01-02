'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Dumbbell,
  History,
  Lock,
  Wind,
} from 'lucide-react';
import {
  deleteExerciseAction,
  deleteTemplateAction,
  getLastExercisePerformanceAction,
  importBackupAction,
  saveBackRoutineLogAction,
  saveStretchLogAction,
  saveWorkoutAction,
  signOutAction,
  syncSeedTemplatesAction,
  upsertExerciseAction,
  upsertTemplateAction,
  type BackupPayload,
} from '@/app/actions';
import { ActiveWorkoutView } from '@/components/ActiveWorkoutView';
import { BackRoutinePlayerView } from '@/components/BackRoutinePlayerView';
import { ExerciseAnalyticsSheet } from '@/components/ExerciseAnalyticsSheet';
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
import { WarmupView } from '@/components/WarmupView';
import { Button } from '@/components/ui/button';
import { formatDuration } from '@/labels';
import {
  buildCatalogSummariesFromLogs,
  type ExerciseCatalogSummary,
} from '@/lib/analytics-shared';
import { getWeeklyWorkoutCount } from '@/lib/progress';
import { unlockStretchAudio } from '@/lib/stretch-audio';
import { blurActiveElement } from '@/lib/utils';
import type {
  ActiveWorkoutDraft,
  BackRoutineLog,
  Exercise,
  LastExercisePerformanceMap,
  NavTab,
  StretchLog,
  WorkoutLog,
  WorkoutTemplate,
} from '@/types';

interface GymTrackerAppProps {
  userId: string;
  initialExercises: Exercise[];
  initialTemplates: WorkoutTemplate[];
  initialWorkoutLogs: WorkoutLog[];
  initialStretchLogs: StretchLog[];
  initialBackRoutineLogs: BackRoutineLog[];
  initialLastPerformance: LastExercisePerformanceMap;
  initialExerciseSummaries: Record<string, ExerciseCatalogSummary>;
}

const DRAFT_KEY_PREFIX = 'sg_active_workout_v1_';

function normalizeDraft(raw: ActiveWorkoutDraft): ActiveWorkoutDraft {
  const exercises = raw.exercises.map((ex, idx) => ({
    ...ex,
    id: ex.id || `item_${idx}_${ex.exerciseId}`,
  }));
  const clampedIdx = Math.max(0, Math.min(exercises.length - 1, raw.currentIndex ?? 0));
  const hasActiveId =
    Boolean(raw.activeExerciseItemId) &&
    exercises.some((ex) => ex.id === raw.activeExerciseItemId);
  const activeExerciseItemId = hasActiveId
    ? raw.activeExerciseItemId
    : exercises[clampedIdx]?.id;
  const resolvedIndex = exercises.findIndex((ex) => ex.id === activeExerciseItemId);

  return {
    ...raw,
    exercises,
    currentIndex: resolvedIndex >= 0 ? resolvedIndex : clampedIdx,
    activeExerciseItemId,
    isPaused: Boolean(raw.isPaused),
    pausedAt: raw.pausedAt ?? null,
    accumulatedPausedMs: raw.accumulatedPausedMs ?? 0,
    pausedRestRemaining: raw.pausedRestRemaining ?? null,
  };
}

export function GymTrackerApp({
  userId,
  initialExercises,
  initialTemplates,
  initialWorkoutLogs,
  initialStretchLogs,
  initialBackRoutineLogs,
  initialLastPerformance,
  initialExerciseSummaries,
}: GymTrackerAppProps) {
  const [tab, setTab] = useState<NavTab>('today');
  const [exercises, setExercises] = useState<Exercise[]>(initialExercises);
  const [templates, setTemplates] = useState<WorkoutTemplate[]>(initialTemplates);
  const [workoutLogs, setWorkoutLogs] = useState<WorkoutLog[]>(initialWorkoutLogs);
  const [stretchLogs, setStretchLogs] = useState<StretchLog[]>(initialStretchLogs);
  const [backRoutineLogs, setBackRoutineLogs] =
    useState<BackRoutineLog[]>(initialBackRoutineLogs);
  const [lastPerformance, setLastPerformance] =
    useState<LastExercisePerformanceMap>(initialLastPerformance);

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

  useEffect(() => {
    setBackRoutineLogs(initialBackRoutineLogs);
  }, [initialBackRoutineLogs]);

  useEffect(() => {
    setLastPerformance(initialLastPerformance);
  }, [initialLastPerformance]);

  // PIN gate state
  const [storedPin, setPinState] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [pinDialogOpen, setPinDialogOpen] = useState(false);
  const [progressExerciseId, setProgressExerciseId] = useState<string | null>(null);
  const [focusWorkoutId, setFocusWorkoutId] = useState<string | null>(null);

  const exerciseSummaries = useMemo(() => {
    if (exercises === initialExercises && workoutLogs === initialWorkoutLogs) {
      return initialExerciseSummaries;
    }
    return buildCatalogSummariesFromLogs(exercises, workoutLogs);
  }, [exercises, workoutLogs, initialExercises, initialWorkoutLogs, initialExerciseSummaries]);

  const weeklyCount = useMemo(
    () => getWeeklyWorkoutCount(workoutLogs),
    [workoutLogs]
  );

  // Workout flow state
  const draftKey = `${DRAFT_KEY_PREFIX}${userId}`;
  const [draft, setDraft] = useState<ActiveWorkoutDraft | null>(null);
  const [warmupTemplate, setWarmupTemplate] = useState<WorkoutTemplate | null>(null);
  const [inFocusMode, setInFocusMode] = useState(false);
  const [inStretchMode, setInStretchMode] = useState(false);
  const [inBackRoutineMode, setInBackRoutineMode] = useState(false);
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
          setDraft(normalizeDraft(parsed));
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

  function openWarmup(template: WorkoutTemplate) {
    setWarmupTemplate(template);
  }

  async function startMainWorkout(template: WorkoutTemplate) {
    const exerciseMap = new Map(exercises.map((e) => [e.id, e]));
    const exerciseIds = template.items.map((item) => item.exerciseId);

    let perfMap: LastExercisePerformanceMap = lastPerformance;
    try {
      const fresh = await getLastExercisePerformanceAction(exerciseIds);
      perfMap = { ...lastPerformance, ...fresh };
      setLastPerformance(perfMap);
    } catch {
      // Fallback to cached initial performance when offline
    }

    const nowTs = Date.now();
    const newExercises = template.items.map((item, idx) => {
      const ex = exerciseMap.get(item.exerciseId);
      const eqType = ex?.equipmentType ?? 'machine';
      const trackingMode = ex?.trackingMode ?? 'reps';
      const recalled = perfMap[item.exerciseId];
      const sessionItemId = `item_${nowTs}_${idx}_${item.exerciseId}`;

      const sets =
        recalled && recalled.length > 0
          ? recalled.map((prevSet, i) => ({
              exerciseId: item.exerciseId,
              setNumber: i + 1,
              equipmentType: eqType,
              trackingMode,
              loadValue:
                eqType === 'bodyweight'
                  ? null
                  : (prevSet.loadValue ?? ex?.defaultLoad ?? 20),
              value: prevSet.value,
              completed: false,
            }))
          : Array.from({ length: Math.max(1, item.targetSets) }, (_, i) => ({
              exerciseId: item.exerciseId,
              setNumber: i + 1,
              equipmentType: eqType,
              trackingMode,
              loadValue: eqType === 'bodyweight' ? null : (ex?.defaultLoad ?? 20),
              value: item.targetValue,
              completed: false,
            }));

      return {
        id: sessionItemId,
        exerciseId: item.exerciseId,
        restSeconds: item.restSeconds,
        sets,
      };
    });

    const newDraft: ActiveWorkoutDraft = {
      templateId: template.id,
      templateName: template.name,
      startedAt: new Date(nowTs).toISOString(),
      currentIndex: 0,
      activeExerciseItemId: newExercises[0]?.id,
      isPaused: false,
      pausedAt: null,
      accumulatedPausedMs: 0,
      pausedRestRemaining: null,
      exercises: newExercises,
    };

    setWarmupTemplate(null);
    persistDraft(newDraft);
    setInFocusMode(true);
  }

  async function handleFinishWorkout(note: string) {
    if (!draft) return;
    const now = Date.now();
    const completedAt = new Date(now).toISOString();
    const effectiveNow = draft.isPaused && draft.pausedAt ? draft.pausedAt : now;
    const elapsedMs = Math.max(
      0,
      effectiveNow - new Date(draft.startedAt).getTime() - (draft.accumulatedPausedMs ?? 0)
    );
    const durationSeconds = Math.max(1, Math.floor(elapsedMs / 1000));
    const exerciseMap = new Map(exercises.map((e) => [e.id, e]));
    const allSets = draft.exercises.flatMap((ex) =>
      ex.sets.map((s) => {
        const currentEx = exerciseMap.get(s.exerciseId);
        const eqType = currentEx?.equipmentType ?? s.equipmentType;
        return {
          ...s,
          equipmentType: eqType,
          loadValue: eqType === 'bodyweight' ? null : s.loadValue,
        };
      })
    );

    const { id } = await saveWorkoutAction({
      templateId: draft.templateId,
      templateName: draft.templateName,
      startedAt: draft.startedAt,
      completedAt,
      durationSeconds,
      note: note.trim() || null,
      sets: allSets,
    });

    const newLog: WorkoutLog = {
      id,
      templateId: draft.templateId,
      templateName: draft.templateName,
      startedAt: draft.startedAt,
      completedAt,
      durationSeconds,
      mealAt515: null,
      energyLevel: null,
      morningWeightKg: null,
      postCheck: null,
      note: note.trim() || null,
      sets: allSets,
    };

    setWorkoutLogs((prev) => [newLog, ...prev]);

    // Update client smart-recall cache immediately for exercises with completed sets
    setLastPerformance((prev) => {
      const next: LastExercisePerformanceMap = { ...prev };
      for (const exState of draft.exercises) {
        const done = exState.sets
          .filter((s) => s.completed)
          .sort((a, b) => a.setNumber - b.setNumber);
        if (done.length > 0) {
          next[exState.exerciseId] = done.map((s, idx) => ({
            setNumber: idx + 1,
            loadValue: s.equipmentType === 'bodyweight' ? null : s.loadValue,
            value: s.value,
          }));
        }
      }
      return next;
    });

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

  if (inBackRoutineMode) {
    return (
      <BackRoutinePlayerView
        onCompleteRoutine={async (durationSeconds) => {
          const saved = await saveBackRoutineLogAction(durationSeconds);
          setBackRoutineLogs((prev) => [saved, ...prev]);
        }}
        onExit={() => {
          setInBackRoutineMode(false);
          setTab('today');
        }}
      />
    );
  }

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

  if (warmupTemplate) {
    return (
      <WarmupView
        template={warmupTemplate}
        onStartWorkout={() => startMainWorkout(warmupTemplate)}
        onCancel={() => setWarmupTemplate(null)}
      />
    );
  }

  if (inFocusMode && draft) {
    return (
      <ActiveWorkoutView
        draft={draft}
        exercises={exercises}
        workoutLogs={workoutLogs}
        lastPerformance={lastPerformance}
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
        className="fixed inset-0 z-20 flex flex-col items-center justify-center overflow-y-auto bg-black px-5 text-center"
        style={{
          paddingTop: 'calc(env(safe-area-inset-top, 0px) + 24px)',
          paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 24px)',
        }}
      >
        <div className="w-full max-w-sm space-y-6">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-2xl border border-[#D4FF00]/45 bg-[#D4FF00]/10 volt-segment-glow">
            <CheckCircle2 className="h-10 w-10 text-[#D4FF00]" />
          </div>

          <div className="space-y-2">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#D4FF00]">
              Završeno
            </p>
            <h2 className="font-display text-4xl font-extrabold uppercase tracking-tight text-white">
              Trening spremljen ✓
            </h2>
            <p className="font-display text-xl font-bold uppercase tracking-tight text-zinc-300">
              {completedWorkoutSummary.templateName}
            </p>
            <p className="font-mono text-xs tabular-nums text-zinc-400">
              TRAJANJE {formatDuration(completedWorkoutSummary.durationSeconds)}
            </p>
          </div>

          <div className="space-y-3 pt-2">
            <Button
              size="lg"
              variant="outline"
              className="w-full"
              onClick={() => {
                blurActiveElement();
                unlockStretchAudio();
                setCompletedWorkoutSummary(null);
                setInStretchMode(true);
              }}
            >
              <Wind className="h-4 w-4 text-[#D4FF00]" />
              Istezanje (5 min)
            </Button>

            <Button
              size="lg"
              className="w-full"
              onClick={() => {
                blurActiveElement();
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
    <>
      {/* Minimal Swiss Athletic Top Header (NO email anywhere) */}
      <header className="fixed top-0 left-0 right-0 z-40 border-b border-white/[0.12] bg-black">
        <div
          className="mx-auto flex w-full max-w-md items-center justify-between px-5 pb-3"
          style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 12px)' }}
        >
        <h1 className="flex items-center gap-2 font-display text-2xl font-extrabold uppercase leading-none tracking-tight text-white">
          <span
            aria-hidden="true"
            className="h-2 w-2 rounded-[2px] bg-[#D4FF00] volt-segment-glow"
          />
          GYM
        </h1>

        <div className="flex items-center gap-3">
          <div
            aria-label={`Tjedni ritam: ${weeklyCount} od 4 treninga`}
            className="flex items-center gap-2.5"
          >
            <span className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] tabular-nums text-zinc-300">
              TJEDAN <span className="text-white">{weeklyCount}</span>
              <span className="text-zinc-500"> / 4</span>
            </span>
            <div className="flex items-center gap-1" aria-hidden="true">
              {[0, 1, 2, 3].map((idx) => (
                <span
                  key={idx}
                  className={`h-1.5 w-3.5 rounded-[1px] transition-colors ${
                    idx < weeklyCount
                      ? 'bg-[#D4FF00] volt-segment-glow'
                      : 'bg-white/[0.12]'
                  }`}
                />
              ))}
            </div>
          </div>

          {storedPin && (
            <button
              type="button"
              onClick={() => {
                blurActiveElement();
                setPinDialogOpen(true);
              }}
              aria-label="Postavke PIN-a"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.12] bg-[#0C0C0E] text-[#D4FF00] transition-transform duration-100 active:scale-[0.97]"
            >
              <Lock className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        className="min-h-[100vh] min-h-[100lvh] px-5 pb-28"
        style={{
          paddingTop: 'calc(env(safe-area-inset-top, 0px) + 68px)',
        }}
      >
        {tab === 'today' && (
          <TodayView
            templates={templates}
            exercises={exercises}
            workoutLogs={workoutLogs}
            backRoutineLogs={backRoutineLogs}
            draft={draft}
            onStartWorkout={openWarmup}
            onResumeDraft={() => setInFocusMode(true)}
            onDiscardDraft={() => persistDraft(null)}
            onStartStretch={() => {
              unlockStretchAudio();
              setInStretchMode(true);
            }}
            onStartBackRoutine={() => {
              unlockStretchAudio();
              setInBackRoutineMode(true);
            }}
          />
        )}

        {tab === 'exercises' && (
          <ExercisesView
            exercises={exercises}
            templates={templates}
            exerciseSummaries={exerciseSummaries}
            onStartWorkout={openWarmup}
            onOpenProgress={(ex) => setProgressExerciseId(ex.id)}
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
            onSyncSeedTemplates={async () => {
              const res = await syncSeedTemplatesAction();
              setExercises(res.exercises);
              setTemplates(res.templates);
            }}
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
            backRoutineLogs={backRoutineLogs}
            exercises={exercises}
            templates={templates}
            exerciseSummaries={exerciseSummaries}
            focusWorkoutId={focusWorkoutId}
            onClearFocusWorkout={() => setFocusWorkoutId(null)}
            hasPin={Boolean(storedPin)}
            onOpenPinSettings={() => setPinDialogOpen(true)}
            onSignOut={() => signOutAction()}
            onOpenProgress={(ex) => setProgressExerciseId(ex.id)}
            onImportBackup={async (payload: BackupPayload) => {
              return await importBackupAction(payload);
            }}
          />
        )}
      </main>

      {/* High-Contrast Docked Bottom Navigation */}
      <nav
        aria-label="Glavna navigacija"
        className="fixed bottom-0 left-0 right-0 z-50 border-t border-white/[0.12] bg-[#08080A]"
        style={{
          paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 6px)',
          paddingTop: '10px',
        }}
      >
        <div className="mx-auto grid max-w-md grid-cols-3">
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
                onClick={() => {
                  blurActiveElement();
                  setTab(item.id);
                }}
                className={`relative flex min-h-[48px] flex-col items-center justify-center gap-1 font-mono text-[10px] font-bold uppercase tracking-[0.14em] transition-transform duration-100 active:scale-[0.97] ${
                  active ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`absolute inset-x-7 -top-[10px] h-[2px] transition-opacity ${
                    active ? 'bg-[#D4FF00] opacity-100 volt-segment-glow' : 'opacity-0'
                  }`}
                />
                <Icon className={`h-5 w-5 ${active ? 'text-[#D4FF00]' : ''}`} />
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

      <ExerciseAnalyticsSheet
        exercise={exercises.find((e) => e.id === progressExerciseId) ?? null}
        workoutLogs={workoutLogs}
        onClose={() => setProgressExerciseId(null)}
        onSelectWorkout={(workoutId) => {
          setProgressExerciseId(null);
          setFocusWorkoutId(workoutId);
          setTab('history');
        }}
      />
    </>
  );
}
