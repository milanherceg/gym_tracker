'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Check,
  Loader2,
  Minus,
  Pause,
  Play,
  Plus,
  ShieldCheck,
  Timer,
  Watch,
} from 'lucide-react';
import { WheelPicker } from '@/components/WheelPicker';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import {
  EQUIPMENT_LABELS,
  formatDuration,
  formatLoadDisplay,
  formatPreviousSetReference,
  TRACKING_UNIT_LABELS,
} from '@/labels';
import { triggerAppleWatchTimer } from '@/lib/watch-shortcut';
import type {
  ActiveWorkoutDraft,
  Exercise,
  WorkoutLog,
  WorkoutSetLog,
} from '@/types';

interface ActiveWorkoutViewProps {
  draft: ActiveWorkoutDraft;
  exercises: Exercise[];
  workoutLogs: WorkoutLog[];
  onUpdateDraft: (next: ActiveWorkoutDraft) => void;
  onFinishWorkout: (note: string) => Promise<void>;
  onCancelWorkout: () => void;
}

export function ActiveWorkoutView({
  draft,
  exercises,
  workoutLogs,
  onUpdateDraft,
  onFinishWorkout,
  onCancelWorkout,
}: ActiveWorkoutViewProps) {
  const exerciseMap = useMemo(
    () => new Map(exercises.map((e) => [e.id, e])),
    [exercises]
  );

  // Elapsed workout timer (Date.now() timestamp based)
  const [elapsedSeconds, setElapsedSeconds] = useState(() =>
    Math.max(0, Math.floor((Date.now() - new Date(draft.startedAt).getTime()) / 1000))
  );

  useEffect(() => {
    const syncElapsed = () => {
      setElapsedSeconds(
        Math.max(0, Math.floor((Date.now() - new Date(draft.startedAt).getTime()) / 1000))
      );
    };
    syncElapsed();
    const id = window.setInterval(syncElapsed, 1000);
    const onVis = () => {
      if (document.visibilityState === 'visible') syncElapsed();
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', syncElapsed);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('focus', syncElapsed);
    };
  }, [draft.startedAt]);

  // Automatic rest timer (Date.now() timestamp based for iOS backgrounding)
  const [restEndsAt, setRestEndsAt] = useState<number | null>(null);
  const [restRemaining, setRestRemaining] = useState<number | null>(null);

  useEffect(() => {
    if (restEndsAt === null) {
      setRestRemaining(null);
      return;
    }

    const syncRest = () => {
      const left = Math.ceil((restEndsAt - Date.now()) / 1000);
      if (left <= 0) {
        setRestEndsAt(null);
        setRestRemaining(null);
      } else {
        setRestRemaining(left);
      }
    };

    syncRest();
    const id = window.setInterval(syncRest, 250);
    const onVis = () => {
      if (document.visibilityState === 'visible') syncRest();
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', syncRest);

    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('focus', syncRest);
    };
  }, [restEndsAt]);

  // Inline stopwatch for trackingMode === 'seconds' (Date.now() based)
  const [stopwatchSetIdx, setStopwatchSetIdx] = useState<number | null>(null);
  const [stopwatchStartedAt, setStopwatchStartedAt] = useState<number | null>(null);
  const [stopwatchSec, setStopwatchSec] = useState(0);

  useEffect(() => {
    if (stopwatchSetIdx === null || stopwatchStartedAt === null) return;
    const syncStopwatch = () => {
      setStopwatchSec(Math.max(0, Math.floor((Date.now() - stopwatchStartedAt) / 1000)));
    };
    syncStopwatch();
    const id = window.setInterval(syncStopwatch, 250);
    const onVis = () => {
      if (document.visibilityState === 'visible') syncStopwatch();
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', syncStopwatch);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('focus', syncStopwatch);
    };
  }, [stopwatchSetIdx, stopwatchStartedAt]);

  // Completed sets that the user explicitly tapped to re-expand for editing
  const [expandedCompletedKeys, setExpandedCompletedKeys] = useState<Set<string>>(
    () => new Set()
  );

  // Dialogs
  const [swapOpen, setSwapOpen] = useState(false);
  const [finishOpen, setFinishOpen] = useState(false);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const currentItem = draft.exercises[draft.currentIndex];
  const currentExercise = currentItem
    ? exerciseMap.get(currentItem.exerciseId)
    : undefined;

  const substitutes = useMemo(() => {
    if (!currentExercise) return [];
    return currentExercise.substituteIds
      .map((id) => exerciseMap.get(id))
      .filter((e): e is Exercise => e !== undefined);
  }, [currentExercise, exerciseMap]);

  // Previous workout reference per set number for current exercise
  const previousSetsByNumber = useMemo(() => {
    const map = new Map<number, WorkoutSetLog>();
    if (!currentExercise) return map;
    for (const log of workoutLogs) {
      const matching = log.sets.filter(
        (s) => s.exerciseId === currentExercise.id && s.completed
      );
      if (matching.length > 0) {
        for (const s of matching) {
          map.set(s.setNumber, s);
        }
        break;
      }
    }
    return map;
  }, [workoutLogs, currentExercise]);

  if (!currentItem || !currentExercise) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-[#050507] p-6 text-center">
        <p className="text-sm text-zinc-400">Vježba nije pronađena.</p>
        <Button className="mt-4" onClick={onCancelWorkout}>
          Povratak na Danas
        </Button>
      </div>
    );
  }

  const totalExercises = draft.exercises.length;
  const isFirstExercise = draft.currentIndex === 0;
  const isLastExercise = draft.currentIndex >= totalExercises - 1;
  const progressPct = Math.round(((draft.currentIndex + 1) / totalExercises) * 100);
  const unitLabel = TRACKING_UNIT_LABELS[currentExercise.trackingMode];
  const firstUncompletedIdx = currentItem.sets.findIndex((s) => !s.completed);
  const completedCount = currentItem.sets.filter((s) => s.completed).length;

  function updateSet(setIdx: number, patch: Partial<WorkoutSetLog>) {
    const nextExercises = draft.exercises.map((exState, idx) => {
      if (idx !== draft.currentIndex) return exState;
      const nextSets = exState.sets.map((s, sIdx) =>
        sIdx === setIdx ? { ...s, ...patch } : s
      );
      return { ...exState, sets: nextSets };
    });
    onUpdateDraft({ ...draft, exercises: nextExercises });
  }

  function startRestTimer(seconds: number) {
    setRestEndsAt(Date.now() + Math.max(1, seconds) * 1000);
  }

  function toggleSetCompleted(setIdx: number) {
    const set = currentItem.sets[setIdx];
    const nextCompleted = !set.completed;
    const setKey = `${currentItem.exerciseId}-${set.setNumber}`;
    if (nextCompleted) {
      setExpandedCompletedKeys((prev) => {
        if (!prev.has(setKey)) return prev;
        const next = new Set(prev);
        next.delete(setKey);
        return next;
      });
    }
    updateSet(setIdx, { completed: nextCompleted });
    if (nextCompleted) {
      startRestTimer(currentItem.restSeconds);
    }
  }

  function toggleCompletedExpanded(setKey: string) {
    setExpandedCompletedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(setKey)) {
        next.delete(setKey);
      } else {
        next.add(setKey);
      }
      return next;
    });
  }

  function addExtraSet() {
    const lastSet = currentItem.sets[currentItem.sets.length - 1];
    const nextNumber = currentItem.sets.length + 1;
    const newSet: WorkoutSetLog = {
      exerciseId: currentExercise!.id,
      setNumber: nextNumber,
      equipmentType: currentExercise!.equipmentType,
      trackingMode: currentExercise!.trackingMode,
      loadValue:
        currentExercise!.equipmentType === 'bodyweight'
          ? null
          : (lastSet?.loadValue ?? currentExercise!.defaultLoad ?? 20),
      value: lastSet
        ? lastSet.value
        : currentExercise!.trackingMode === 'seconds'
          ? 15
          : 12,
      completed: false,
    };
    const nextExercises = draft.exercises.map((exState, idx) =>
      idx === draft.currentIndex
        ? { ...exState, sets: [...exState.sets, newSet] }
        : exState
    );
    onUpdateDraft({ ...draft, exercises: nextExercises });
  }

  function swapCurrentExercise(newEx: Exercise) {
    const nextExercises = draft.exercises.map((exState, idx) => {
      if (idx !== draft.currentIndex) return exState;
      return {
        ...exState,
        exerciseId: newEx.id,
        sets: exState.sets.map((s) => ({
          ...s,
          exerciseId: newEx.id,
          equipmentType: newEx.equipmentType,
          trackingMode: newEx.trackingMode,
          loadValue:
            newEx.equipmentType === 'bodyweight'
              ? null
              : (newEx.defaultLoad ?? 20),
          completed: false,
        })),
      };
    });
    setStopwatchSetIdx(null);
    setStopwatchStartedAt(null);
    onUpdateDraft({ ...draft, exercises: nextExercises });
    setSwapOpen(false);
  }

  function toggleStopwatch(setIdx: number) {
    if (stopwatchSetIdx === setIdx) {
      updateSet(setIdx, { value: Math.max(1, stopwatchSec) });
      setStopwatchSetIdx(null);
      setStopwatchStartedAt(null);
      setStopwatchSec(0);
    } else {
      setStopwatchSec(0);
      setStopwatchStartedAt(Date.now());
      setStopwatchSetIdx(setIdx);
    }
  }

  function goToExercise(targetIndex: number) {
    const clamped = Math.max(0, Math.min(totalExercises - 1, targetIndex));
    setStopwatchSetIdx(null);
    setStopwatchStartedAt(null);
    onUpdateDraft({ ...draft, currentIndex: clamped });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function submitFinish() {
    setSaving(true);
    try {
      await onFinishWorkout(note);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-dvh bg-[#050507] pb-44">
      {/* Minimal Fixed Safe-Area Header (NO finish button here) */}
      <header
        className="fixed top-0 left-1/2 z-40 w-full max-w-md -translate-x-1/2 border-b border-white/[0.06] bg-[#050507]/85 px-4 pb-3 backdrop-blur-xl"
        style={{ paddingTop: 'calc(env(safe-area-inset-top) + 10px)' }}
      >
        {/* Slim progress bar */}
        <div className="mb-2.5 h-1 w-full overflow-hidden rounded-full bg-white/[0.07]">
          <div
            className="h-full rounded-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-[11px] font-semibold">
              <span className="tabular-nums text-zinc-300">
                Vježba {draft.currentIndex + 1} / {totalExercises}
              </span>
              <span className="text-zinc-600">•</span>
              <span className="inline-flex items-center gap-1 tabular-nums text-emerald-400">
                <Timer className="h-3 w-3" />
                {formatDuration(elapsedSeconds)}
              </span>
              <span className="text-zinc-600">•</span>
              <span className="tabular-nums text-zinc-400">
                {completedCount}/{currentItem.sets.length} serija
              </span>
            </div>

            <h1 className="mt-1 truncate text-lg font-bold tracking-tight text-zinc-50">
              {currentExercise.name}
            </h1>
            <p className="text-xs text-zinc-400">
              {EQUIPMENT_LABELS[currentExercise.equipmentType]}
            </p>
          </div>

          {substitutes.length > 0 && (
            <button
              type="button"
              onClick={() => setSwapOpen(true)}
              aria-label="Zamijeni vježbu"
              className="mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-white/[0.08] bg-zinc-900/75 text-zinc-300 transition-all hover:text-emerald-300 active:scale-[0.97]"
            >
              <ArrowLeftRight className="h-4 w-4" />
            </button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main
        className="space-y-3.5 px-4"
        style={{ paddingTop: 'calc(env(safe-area-inset-top) + 114px)' }}
      >
        {/* Subtle breathing & setup cue */}
        <div className="rounded-3xl border border-emerald-500/20 bg-emerald-950/20 px-4 py-3 backdrop-blur-xl">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <div className="min-w-0 space-y-0.5">
              <p className="text-xs font-semibold text-emerald-200">
                {currentExercise.breathingCue}
              </p>
              {currentExercise.setupNote && (
                <p className="text-[11px] leading-relaxed text-emerald-200/70">
                  {currentExercise.setupNote}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Sets List */}
        <div className="space-y-2.5">
          {currentItem.sets.map((set, idx) => {
            const prevSet = previousSetsByNumber.get(set.setNumber);
            const isTimerRunning = stopwatchSetIdx === idx;
            const setKey = `${currentItem.exerciseId}-${set.setNumber}`;
            const isCollapsedCompleted =
              set.completed && !expandedCompletedKeys.has(setKey);
            const isActiveSet = !set.completed && idx === firstUncompletedIdx;

            const load = formatLoadDisplay(
              currentExercise.equipmentType,
              set.loadValue
            );
            const summaryValue =
              currentExercise.equipmentType === 'bodyweight'
                ? `${set.value} ${unitLabel}`
                : currentExercise.trackingMode === 'seconds'
                  ? `${load.primary} × ${set.value} ${unitLabel}`
                  : `${load.primary} × ${set.value}`;

            // Collapsed Completed Set Row
            if (isCollapsedCompleted) {
              return (
                <button
                  key={set.setNumber}
                  type="button"
                  onClick={() => toggleCompletedExpanded(setKey)}
                  aria-label={`Uredi završenu seriju ${set.setNumber}`}
                  className="flex w-full items-center justify-between rounded-2xl border border-emerald-500/20 bg-zinc-900/50 px-4 py-3 text-left transition-all hover:border-emerald-500/35 active:scale-[0.97]"
                >
                  <div className="flex items-center gap-2.5 text-xs tabular-nums">
                    <span className="font-semibold text-zinc-400">
                      Serija {set.setNumber}
                    </span>
                    <span className="text-zinc-600">•</span>
                    <span className="font-semibold text-zinc-100">
                      {summaryValue}
                    </span>
                  </div>
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
                    <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                  </span>
                </button>
              );
            }

            // Expanded Active Set OR Re-expanded Completed Set
            if (isActiveSet || set.completed) {
              return (
                <div
                  key={set.setNumber}
                  className={`rounded-3xl border p-4 backdrop-blur-xl transition-all ${
                    set.completed
                      ? 'border-emerald-500/35 bg-emerald-950/15'
                      : 'border-emerald-500/40 bg-zinc-900/75 shadow-lg shadow-emerald-950/20'
                  }`}
                >
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex h-7 items-center rounded-full bg-emerald-500/15 px-2.5 text-xs font-bold tabular-nums text-emerald-300 ring-1 ring-emerald-500/30">
                        Serija {set.setNumber}
                      </span>
                      {prevSet && (
                        <span className="text-[11px] tabular-nums text-zinc-400">
                          {formatPreviousSetReference(
                            prevSet.equipmentType,
                            prevSet.trackingMode,
                            prevSet.loadValue,
                            prevSet.value
                          )}
                        </span>
                      )}
                    </div>

                    {set.completed && (
                      <button
                        type="button"
                        onClick={() => toggleCompletedExpanded(setKey)}
                        className="rounded-xl px-2.5 py-1 text-[11px] font-semibold text-zinc-400 transition-all hover:bg-white/[0.06] hover:text-zinc-200 active:scale-[0.97]"
                      >
                        Sažmi
                      </button>
                    )}
                  </div>

                  {/* Wheel Picker + Reps/Seconds Controls */}
                  <div
                    className={`flex items-center gap-4 ${
                      currentExercise.equipmentType === 'bodyweight'
                        ? 'justify-center'
                        : 'justify-between'
                    }`}
                  >
                    {currentExercise.equipmentType !== 'bodyweight' && (
                      <WheelPicker
                        equipmentType={currentExercise.equipmentType}
                        value={set.loadValue}
                        onChange={(nextLoad) => updateSet(idx, { loadValue: nextLoad })}
                      />
                    )}

                    <div className="flex flex-1 flex-col items-center justify-center gap-2.5">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            updateSet(idx, { value: Math.max(0, set.value - 1) })
                          }
                          aria-label="Smanji"
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/[0.08] bg-zinc-950/90 text-zinc-200 transition-all active:scale-[0.95]"
                        >
                          <Minus className="h-4 w-4" />
                        </button>

                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          aria-label={`Količina (${unitLabel})`}
                          value={set.value}
                          onChange={(e) =>
                            updateSet(idx, {
                              value: Math.max(0, parseInt(e.target.value, 10) || 0),
                            })
                          }
                          className="h-12 w-16 rounded-2xl border border-white/[0.1] bg-zinc-950/90 text-center text-base font-bold tabular-nums text-zinc-50 focus:border-emerald-500/60 focus:outline-none"
                        />

                        <button
                          type="button"
                          onClick={() => updateSet(idx, { value: set.value + 1 })}
                          aria-label="Povećaj"
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/[0.08] bg-zinc-950/90 text-zinc-200 transition-all active:scale-[0.95]"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>

                      <span className="text-[11px] font-medium tracking-wide text-zinc-400">
                        {currentExercise.trackingMode === 'seconds'
                          ? 'sekundi'
                          : 'ponavljanja'}
                      </span>

                      {currentExercise.trackingMode === 'seconds' && (
                        <button
                          type="button"
                          onClick={() => toggleStopwatch(idx)}
                          className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-all active:scale-[0.97] ${
                            isTimerRunning
                              ? 'border-amber-500/50 bg-amber-500/20 text-amber-300'
                              : 'border-white/[0.08] bg-white/[0.05] text-zinc-200'
                          }`}
                        >
                          {isTimerRunning ? (
                            <>
                              <Pause className="h-3.5 w-3.5" />
                              <span className="tabular-nums">{stopwatchSec}s</span>
                            </>
                          ) : (
                            <>
                              <Play className="h-3.5 w-3.5" />
                              <span>Štoperica</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Primary Set Confirm Button */}
                  <Button
                    type="button"
                    size="lg"
                    variant={set.completed ? 'secondary' : 'default'}
                    onClick={() => toggleSetCompleted(idx)}
                    className="mt-4 w-full"
                  >
                    <Check className="h-5 w-5 stroke-[2.5]" />
                    {set.completed ? 'Odznači seriju' : 'Potvrdi seriju'}
                  </Button>
                </div>
              );
            }

            // Upcoming Compact Row
            return (
              <div
                key={set.setNumber}
                className="flex items-center justify-between gap-2 rounded-2xl border border-white/[0.06] bg-zinc-900/40 px-4 py-2.5"
              >
                <div className="flex items-center gap-2.5 text-xs tabular-nums">
                  <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-white/[0.06] text-xs font-semibold text-zinc-400">
                    {set.setNumber}
                  </span>
                  <span className="font-medium text-zinc-300">
                    {summaryValue}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => toggleSetCompleted(idx)}
                  aria-label={`Označi seriju ${set.setNumber} završenom`}
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.04] text-zinc-400 transition-all hover:bg-white/[0.08] hover:text-zinc-200 active:scale-[0.95]"
                >
                  <Check className="h-4 w-4" />
                </button>
              </div>
            );
          })}
        </div>

        <Button
          type="button"
          variant="outline"
          className="w-full"
          onClick={addExtraSet}
        >
          <Plus className="h-4 w-4" />
          Dodaj seriju
        </Button>
      </main>

      {/* Fixed Frosted Bottom Action Dock */}
      <div
        className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-md border-t border-white/[0.08] bg-[#050507]/85 px-4 pt-3 backdrop-blur-xl"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}
      >
        {/* Docked Rest Timer Strip */}
        {restRemaining !== null && (
          <div className="mb-3 flex items-center justify-between gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-950/35 px-3.5 py-2.5">
            <div className="flex items-center gap-2.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                Odmor
              </span>
              <span className="text-xl font-bold tabular-nums text-zinc-50">
                {formatDuration(restRemaining)}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setRestEndsAt((prev) =>
                    (prev ?? Date.now()) + 30 * 1000
                  )
                }
                className="min-h-[34px] rounded-xl border border-white/[0.1] bg-white/[0.06] px-2.5 text-xs font-semibold tabular-nums text-zinc-100 transition-all active:scale-[0.97]"
              >
                +30s
              </button>
              <button
                type="button"
                onClick={() => triggerAppleWatchTimer(restRemaining)}
                aria-label="Pošalji odmor na Apple Watch"
                className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-2.5 text-xs font-semibold text-emerald-300 transition-all active:scale-[0.97]"
              >
                <Watch className="h-3.5 w-3.5" />
                Sat
              </button>
              <button
                type="button"
                onClick={() => setRestEndsAt(null)}
                className="min-h-[34px] rounded-xl px-2.5 text-xs font-semibold text-zinc-400 transition-all hover:text-zinc-200 active:scale-[0.97]"
              >
                Preskoči
              </button>
            </div>
          </div>
        )}

        {/* Primary Navigation & Finish Controls */}
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            disabled={isFirstExercise}
            aria-label="Prethodna vježba"
            onClick={() => goToExercise(draft.currentIndex - 1)}
            className="h-12 w-12 shrink-0"
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>

          {isLastExercise ? (
            <Button
              type="button"
              size="lg"
              className="h-12 flex-1"
              onClick={() => setFinishOpen(true)}
            >
              <Check className="h-5 w-5 stroke-[2.5]" />
              Završi trening
            </Button>
          ) : (
            <>
              <Button
                type="button"
                size="lg"
                variant="secondary"
                className="h-12 flex-1"
                onClick={() => goToExercise(draft.currentIndex + 1)}
              >
                Završi vježbu
                <ArrowRight className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-12 shrink-0 px-3.5 text-xs font-semibold text-emerald-300 border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20"
                onClick={() => setFinishOpen(true)}
              >
                Završi
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Swap Exercise Sheet */}
      <Dialog open={swapOpen} onOpenChange={setSwapOpen}>
        <DialogContent sheet>
          <DialogHeader>
            <DialogTitle>Zamijeni vježbu</DialogTitle>
            <DialogDescription>
              Odaberi zamjenu za {currentExercise.name}.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 space-y-2.5">
            {substitutes.map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => swapCurrentExercise(sub)}
                className="flex w-full items-center justify-between rounded-2xl border border-white/[0.08] bg-zinc-950/90 p-4 text-left transition-all hover:border-emerald-500/40 active:scale-[0.97]"
              >
                <div className="min-w-0 pr-3">
                  <p className="font-semibold text-zinc-100">{sub.name}</p>
                  <p className="mt-0.5 text-xs text-zinc-400">
                    {EQUIPMENT_LABELS[sub.equipmentType]} · {sub.breathingCue}
                  </p>
                </div>
                <ArrowLeftRight className="h-4 w-4 shrink-0 text-emerald-400" />
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* Finish Workout Confirmation Sheet */}
      <Dialog open={finishOpen} onOpenChange={setFinishOpen}>
        <DialogContent sheet>
          <DialogHeader>
            <DialogTitle>Završiti trening?</DialogTitle>
            <DialogDescription className="tabular-nums">
              {draft.templateName} · Trajanje {formatDuration(elapsedSeconds)}
            </DialogDescription>
          </DialogHeader>

          <div className="mt-4 space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="workout-note" className="text-xs font-medium text-zinc-300">
                Bilješka (opcionalno)
              </label>
              <Textarea
                id="workout-note"
                placeholder="Položaj sjedala, osjećaj, napomena za sljedeći put..."
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-2">
              <Button size="lg" className="w-full" disabled={saving} onClick={submitFinish}>
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Spremanje...
                  </>
                ) : (
                  'Spremi i završi trening'
                )}
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="w-full text-red-400 hover:text-red-300"
                onClick={onCancelWorkout}
                disabled={saving}
              >
                Odustani bez spremanja
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
