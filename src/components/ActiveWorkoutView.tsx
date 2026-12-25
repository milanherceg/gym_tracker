'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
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
  Square,
  Trash2,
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
  TRACKING_UNIT_LABELS,
} from '@/labels';
import { blurActiveElement } from '@/lib/utils';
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

function formatCompactNum(val: number | null): string {
  const num = val ?? 0;
  return Number.isInteger(num) ? String(num) : String(Number(num.toFixed(1)));
}

function formatCompactSetSummary(set: WorkoutSetLog): string {
  const secSuffix = set.trackingMode === 'seconds' ? 's' : '';
  if (set.equipmentType === 'bodyweight') {
    return `${set.value}${secSuffix}`;
  }
  return `${formatCompactNum(set.loadValue)}×${set.value}${secSuffix}`;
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
  const [restTotalSeconds, setRestTotalSeconds] = useState<number>(60);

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

  const currentItem = draft.exercises[draft.currentIndex];
  const currentExercise = currentItem
    ? exerciseMap.get(currentItem.exerciseId)
    : undefined;

  // Single active set focus index
  const [activeSetIdx, setActiveSetIdx] = useState<number>(() => {
    const firstOpen = currentItem?.sets.findIndex((s) => !s.completed) ?? -1;
    return firstOpen >= 0 ? firstOpen : 0;
  });

  // Inline tap-to-edit for reps/seconds (only opened on explicit tap)
  const [editingReps, setEditingReps] = useState(false);
  const [repsDraftText, setRepsDraftText] = useState('');
  const repsInputRef = useRef<HTMLInputElement | null>(null);

  // Confirm Volt pulse + auto-advance timers
  const [confirmPulse, setConfirmPulse] = useState(false);
  const pulseTimerRef = useRef<number | null>(null);
  const advanceTimerRef = useRef<number | null>(null);

  const clearPendingTimers = () => {
    if (pulseTimerRef.current) {
      window.clearTimeout(pulseTimerRef.current);
      pulseTimerRef.current = null;
    }
    if (advanceTimerRef.current) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearPendingTimers();
  }, []);

  // Reset active set focus when changing or swapping exercise
  useEffect(() => {
    if (advanceTimerRef.current) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    setEditingReps(false);
    const firstOpen = currentItem?.sets.findIndex((s) => !s.completed) ?? -1;
    setActiveSetIdx(firstOpen >= 0 ? firstOpen : 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.currentIndex, currentItem?.exerciseId]);

  // Dialogs
  const [swapOpen, setSwapOpen] = useState(false);
  const [finishOpen, setFinishOpen] = useState(false);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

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
      <div className="flex min-h-dvh flex-col items-center justify-center bg-black p-6 text-center">
        <p className="font-mono text-xs uppercase tracking-[0.16em] text-zinc-400">
          Vježba nije pronađena.
        </p>
        <Button className="mt-4" onClick={onCancelWorkout}>
          Povratak na Danas
        </Button>
      </div>
    );
  }

  const totalExercises = draft.exercises.length;
  const isFirstExercise = draft.currentIndex === 0;
  const isLastExercise = draft.currentIndex >= totalExercises - 1;
  const safeSetIdx = Math.min(activeSetIdx, Math.max(0, currentItem.sets.length - 1));
  const activeSet = currentItem.sets[safeSetIdx];
  const prevSet = previousSetsByNumber.get(activeSet.setNumber);
  const isTimerRunning = stopwatchSetIdx === safeSetIdx;
  const canDeleteSet = currentItem.sets.length > 1;
  const allCurrentSetsCompleted = currentItem.sets.every((s) => s.completed);
  const unitLabel = TRACKING_UNIT_LABELS[currentExercise.trackingMode];
  const restProgressPct =
    restRemaining !== null && restTotalSeconds > 0
      ? Math.max(0, Math.min(100, (restRemaining / restTotalSeconds) * 100))
      : 0;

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
    const safeSec = Math.max(1, seconds);
    setRestTotalSeconds(safeSec);
    setRestEndsAt(Date.now() + safeSec * 1000);
  }

  function selectSetPill(idx: number) {
    blurActiveElement();
    if (advanceTimerRef.current) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    setEditingReps(false);
    setActiveSetIdx(idx);
  }

  function handleConfirmActiveSet() {
    blurActiveElement();
    if (advanceTimerRef.current) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }

    const nextCompleted = !activeSet.completed;
    updateSet(safeSetIdx, { completed: nextCompleted });

    if (nextCompleted) {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(35);
      }

      setConfirmPulse(false);
      window.requestAnimationFrame(() => {
        setConfirmPulse(true);
      });
      if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
      pulseTimerRef.current = window.setTimeout(() => {
        setConfirmPulse(false);
      }, 420);

      startRestTimer(currentItem.restSeconds);

      // Find next uncompleted set (after current first, then wrap around)
      const afterIdx = currentItem.sets.findIndex(
        (s, idx) => idx > safeSetIdx && !s.completed
      );
      const wrapIdx =
        afterIdx >= 0
          ? afterIdx
          : currentItem.sets.findIndex((s, idx) => idx !== safeSetIdx && !s.completed);

      if (wrapIdx >= 0) {
        advanceTimerRef.current = window.setTimeout(() => {
          setEditingReps(false);
          setActiveSetIdx(wrapIdx);
          advanceTimerRef.current = null;
        }, 220);
      }
    }
  }

  function addExtraSet() {
    blurActiveElement();
    if (advanceTimerRef.current) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    setEditingReps(false);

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
    setActiveSetIdx(currentItem.sets.length);
  }

  function deleteSet(setIdx: number) {
    if (currentItem.sets.length <= 1) return;
    blurActiveElement();
    if (advanceTimerRef.current) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    setEditingReps(false);

    const nextExercises = draft.exercises.map((exState, idx) => {
      if (idx !== draft.currentIndex) return exState;
      const filtered = exState.sets.filter((_, sIdx) => sIdx !== setIdx);
      const renumbered = filtered.map((s, i) => ({ ...s, setNumber: i + 1 }));
      return { ...exState, sets: renumbered };
    });

    if (stopwatchSetIdx === setIdx) {
      setStopwatchSetIdx(null);
      setStopwatchStartedAt(null);
      setStopwatchSec(0);
    } else if (stopwatchSetIdx !== null && stopwatchSetIdx > setIdx) {
      setStopwatchSetIdx(stopwatchSetIdx - 1);
    }

    onUpdateDraft({ ...draft, exercises: nextExercises });
    setActiveSetIdx(Math.min(setIdx, currentItem.sets.length - 2));
  }

  function openSwapDialog() {
    blurActiveElement();
    setSwapOpen(true);
  }

  function openFinishDialog() {
    blurActiveElement();
    setFinishOpen(true);
  }

  function swapCurrentExercise(newEx: Exercise) {
    blurActiveElement();
    clearPendingTimers();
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
    setStopwatchSec(0);
    setEditingReps(false);
    setActiveSetIdx(0);
    onUpdateDraft({ ...draft, exercises: nextExercises });
    setSwapOpen(false);
  }

  function toggleStopwatch(setIdx: number) {
    blurActiveElement();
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
    blurActiveElement();
    clearPendingTimers();
    const clamped = Math.max(0, Math.min(totalExercises - 1, targetIndex));
    setStopwatchSetIdx(null);
    setStopwatchStartedAt(null);
    setStopwatchSec(0);
    setEditingReps(false);
    onUpdateDraft({ ...draft, currentIndex: clamped });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function startEditingReps() {
    setRepsDraftText(String(activeSet.value));
    setEditingReps(true);
    window.requestAnimationFrame(() => {
      repsInputRef.current?.focus();
      repsInputRef.current?.select();
    });
  }

  function commitRepsEdit() {
    const parsed = parseInt(repsDraftText, 10);
    if (!Number.isNaN(parsed) && parsed >= 0) {
      updateSet(safeSetIdx, { value: parsed });
    }
    setEditingReps(false);
  }

  async function submitFinish() {
    blurActiveElement();
    setSaving(true);
    try {
      await onFinishWorkout(note);
    } finally {
      setSaving(false);
    }
  }

  const prevRefText = prevSet
    ? prevSet.equipmentType === 'bodyweight'
      ? `PROŠLI: ${prevSet.value} ${unitLabel}`
      : `PROŠLI: ${formatCompactNum(prevSet.loadValue)} kg × ${prevSet.value}`
    : null;

  return (
    <div className="min-h-dvh bg-black pb-40">
      {/* Minimal Fixed Safe-Area Header (NO finish button here) */}
      <header
        className="fixed top-0 left-1/2 z-40 w-full max-w-md -translate-x-1/2 border-b border-white/[0.12] bg-black/95 px-4 pb-3 backdrop-blur-xl"
        style={{ paddingTop: 'calc(env(safe-area-inset-top) + 10px)' }}
      >
        {/* Segmented Exercise Progress Bar */}
        <div className="mb-2.5 flex gap-1" aria-hidden="true">
          {draft.exercises.map((exState, idx) => {
            const done =
              exState.sets.length > 0 && exState.sets.every((s) => s.completed);
            const isCurrent = idx === draft.currentIndex;
            const isFilled = done || idx < draft.currentIndex;
            return (
              <span
                key={`${exState.exerciseId}-${idx}`}
                className={`h-1 flex-1 rounded-[1px] transition-colors ${
                  isFilled
                    ? 'bg-[#D4FF00] volt-segment-glow'
                    : isCurrent
                      ? 'bg-white'
                      : 'bg-white/[0.12]'
                }`}
              />
            );
          })}
        </div>

        {/* Top Meta Row: Index + Bold Stopwatch + Optional Swap */}
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-xs font-bold tabular-nums tracking-[0.14em] text-zinc-400">
            <span className="text-white">
              {String(draft.currentIndex + 1).padStart(2, '0')}
            </span>{' '}
            / {String(totalExercises).padStart(2, '0')}
          </span>

          <div
            aria-label="Trajanje treninga"
            className="inline-flex items-center gap-2"
          >
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full bg-[#D4FF00] animate-pulse"
            />
            <span className="font-mono text-2xl sm:text-3xl font-bold leading-none tabular-nums tracking-tight text-white">
              {formatDuration(elapsedSeconds)}
            </span>
          </div>

          <div className="flex min-w-[48px] justify-end">
            {substitutes.length > 0 && (
              <button
                type="button"
                onClick={openSwapDialog}
                aria-label="Zamijeni vježbu"
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/[0.12] bg-[#0C0C0E] px-2.5 font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-zinc-300 transition-transform duration-100 hover:border-white/25 hover:text-white active:scale-[0.97]"
              >
                <ArrowLeftRight className="h-3 w-3 text-[#D4FF00]" />
                <span>Zamijeni</span>
              </button>
            )}
          </div>
        </div>

        {/* Condensed Bold Exercise Title */}
        <h1 className="mt-2 truncate font-display text-3xl font-extrabold uppercase leading-[1.02] tracking-tight text-white">
          {currentExercise.name}
        </h1>
      </header>

      {/* Main Content: Single Row Set Strip + Single Active Set Focus Stage */}
      <main
        className="space-y-3.5 px-4"
        style={{ paddingTop: 'calc(env(safe-area-inset-top) + 128px)' }}
      >
        {/* Compact Horizontal Set Pill Strip */}
        <div
          className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5"
          role="tablist"
          aria-label="Serije vježbe"
        >
          {currentItem.sets.map((set, idx) => {
            const isSelected = idx === safeSetIdx;
            const summary = formatCompactSetSummary(set);

            let pillClass = 'border-white/15 bg-[#0C0C0E] text-zinc-500';
            if (isSelected && set.completed) {
              pillClass = 'border-[#D4FF00] bg-[#D4FF00] text-black font-bold';
            } else if (isSelected) {
              pillClass = 'border-white bg-white text-black font-bold';
            } else if (set.completed) {
              pillClass =
                'border-[#D4FF00]/40 bg-[#D4FF00]/15 text-[#D4FF00] font-semibold';
            }

            return (
              <button
                key={`${currentItem.exerciseId}-pill-${set.setNumber}`}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => selectSetPill(idx)}
                className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border px-3 font-mono text-xs tabular-nums transition-transform duration-100 active:scale-[0.97] ${pillClass}`}
              >
                <span>S{set.setNumber}</span>
                {set.completed && (
                  <>
                    <span className="opacity-60">•</span>
                    <span>{summary}</span>
                    <Check className="h-3 w-3 stroke-[3]" />
                  </>
                )}
              </button>
            );
          })}

          <button
            type="button"
            onClick={addExtraSet}
            aria-label="Dodaj seriju"
            className="inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded-lg border border-dashed border-white/20 bg-black px-3 font-mono text-xs font-bold text-zinc-300 transition-transform duration-100 hover:border-white/40 hover:text-white active:scale-[0.97]"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Single Active Set Focus Stage */}
        <section
          className={`rounded-2xl border bg-[#0C0C0E] p-4 transition-colors ${
            confirmPulse
              ? 'volt-confirm-pulse border-[#D4FF00]/60'
              : activeSet.completed
                ? 'border-[#D4FF00]/35'
                : 'border-white/[0.12]'
          }`}
        >
          <div
            key={`${currentItem.exerciseId}-${safeSetIdx}`}
            className="stage-enter space-y-5"
          >
            {/* Stage Top Row: Serija X / Y + Delete */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-0.5">
                <span className="font-mono text-xs font-bold uppercase tracking-[0.16em] tabular-nums text-[#D4FF00]">
                  Serija {activeSet.setNumber} / {currentItem.sets.length}
                </span>
                {prevRefText && (
                  <span className="truncate font-mono text-[10px] uppercase tracking-[0.1em] tabular-nums text-zinc-500">
                    {prevRefText}
                  </span>
                )}
              </div>

              {canDeleteSet && (
                <button
                  type="button"
                  onClick={() => deleteSet(safeSetIdx)}
                  aria-label="Obriši seriju"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-red-500/10 hover:text-red-400 active:scale-[0.95] active:text-red-400"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Compact 56px Horizontal Kilaža Wheel */}
            {currentExercise.equipmentType !== 'bodyweight' && (
              <WheelPicker
                key={`${currentItem.exerciseId}-${activeSet.setNumber}`}
                equipmentType={currentExercise.equipmentType}
                value={activeSet.loadValue}
                onChange={(nextLoad) => updateSet(safeSetIdx, { loadValue: nextLoad })}
              />
            )}

            {/* Clean Inline Reps / Seconds Selector */}
            <div className="space-y-2">
              <div className="flex items-center justify-between px-0.5">
                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-400">
                  {currentExercise.trackingMode === 'seconds'
                    ? 'Sekunde'
                    : 'Ponavljanja'}
                </span>
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500">
                  {EQUIPMENT_LABELS[currentExercise.equipmentType]}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    blurActiveElement();
                    updateSet(safeSetIdx, { value: Math.max(0, activeSet.value - 1) });
                  }}
                  aria-label="Smanji"
                  className="flex h-13 w-13 shrink-0 items-center justify-center rounded-xl border border-white/[0.15] bg-[#111114] text-white transition-transform duration-100 hover:border-white/30 active:scale-[0.95]"
                >
                  <Minus className="h-5 w-5" />
                </button>

                {editingReps ? (
                  <input
                    ref={repsInputRef}
                    type="number"
                    inputMode="numeric"
                    min={0}
                    aria-label={`Unesi ${unitLabel}`}
                    value={repsDraftText}
                    onChange={(e) => setRepsDraftText(e.target.value)}
                    onBlur={commitRepsEdit}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitRepsEdit();
                      if (e.key === 'Escape') setEditingReps(false);
                    }}
                    className="h-13 w-28 rounded-xl border border-[#D4FF00] bg-black text-center font-mono text-base font-bold tabular-nums text-[#D4FF00] focus:outline-none"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={startEditingReps}
                    aria-label={`Uredi broj (${unitLabel})`}
                    className="flex h-13 flex-1 items-center justify-center rounded-xl bg-black/50 font-mono text-4xl font-bold leading-none tabular-nums text-white transition-colors hover:bg-black active:scale-[0.98]"
                  >
                    {activeSet.value}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    blurActiveElement();
                    updateSet(safeSetIdx, { value: activeSet.value + 1 });
                  }}
                  aria-label="Povećaj"
                  className="flex h-13 w-13 shrink-0 items-center justify-center rounded-xl border border-white/[0.15] bg-[#111114] text-white transition-transform duration-100 hover:border-white/30 active:scale-[0.95]"
                >
                  <Plus className="h-5 w-5" />
                </button>
              </div>

              {currentExercise.trackingMode === 'seconds' && (
                <button
                  type="button"
                  onClick={() => toggleStopwatch(safeSetIdx)}
                  className={`mt-2 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border font-mono text-xs font-bold uppercase tracking-[0.12em] transition-transform duration-100 active:scale-[0.97] ${
                    isTimerRunning
                      ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                      : 'border-white/[0.12] bg-black text-zinc-200 hover:border-white/25'
                  }`}
                >
                  {isTimerRunning ? (
                    <>
                      <Pause className="h-3.5 w-3.5" />
                      <span className="tabular-nums">Zaustavi ({stopwatchSec}s)</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" />
                      <span>Pokreni štopericu</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {/* Primary Set Confirmation Button */}
            <button
              type="button"
              onClick={handleConfirmActiveSet}
              className={`inline-flex h-14 w-full items-center justify-center gap-2 rounded-xl font-display text-xl font-extrabold uppercase tracking-wider transition-transform duration-100 active:scale-[0.97] ${
                activeSet.completed
                  ? 'border border-[#D4FF00] bg-[#D4FF00]/12 text-[#D4FF00]'
                  : 'bg-white text-black hover:bg-zinc-200'
              }`}
            >
              <Check className="h-5 w-5 stroke-[2.75]" />
              <span>
                {activeSet.completed ? 'Serija potvrđena ✓' : 'Potvrdi seriju'}
              </span>
            </button>
          </div>
        </section>

        {/* Compact Safety / Breathing Cue Strip */}
        <div className="rounded-xl border border-white/[0.1] bg-[#0C0C0E] px-3.5 py-2.5">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D4FF00]" />
            <div className="min-w-0 space-y-0.5">
              <p className="text-xs font-medium leading-snug text-zinc-200">
                {currentExercise.breathingCue}
              </p>
              {currentExercise.setupNote && (
                <p className="text-[11px] leading-snug text-zinc-500">
                  {currentExercise.setupNote}
                </p>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Fixed Bottom Dock */}
      <div
        className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-md border-t border-white/[0.12] bg-black/95 px-4 pt-3 backdrop-blur-xl"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}
      >
        {/* Docked Rest Timer Strip */}
        {restRemaining !== null && (
          <div className="relative mb-3 overflow-hidden rounded-xl border border-[#D4FF00]/35 bg-[#0C0C0E] px-3.5 py-2.5">
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-[2px] bg-white/[0.08]"
            >
              <div
                className="h-full bg-[#D4FF00] transition-[width] duration-200 ease-linear volt-segment-glow"
                style={{ width: `${restProgressPct}%` }}
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-baseline gap-2">
                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-400">
                  Odmor
                </span>
                <span className="font-mono text-xl font-bold leading-none tabular-nums text-[#D4FF00]">
                  {formatDuration(restRemaining)}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    blurActiveElement();
                    setRestTotalSeconds((prev) => prev + 30);
                    setRestEndsAt((prev) => (prev ?? Date.now()) + 30 * 1000);
                  }}
                  className="min-h-[34px] rounded-lg border border-white/[0.12] bg-black px-2.5 font-mono text-xs font-bold tabular-nums text-white transition-transform duration-100 active:scale-[0.97]"
                >
                  +30s
                </button>
                <button
                  type="button"
                  onClick={() => {
                    blurActiveElement();
                    triggerAppleWatchTimer(restRemaining);
                  }}
                  aria-label="Pošalji odmor na Apple Watch"
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#D4FF00]/40 bg-[#D4FF00]/12 px-2.5 font-mono text-[11px] font-bold uppercase text-[#D4FF00] transition-transform duration-100 active:scale-[0.97]"
                >
                  <Watch className="h-3.5 w-3.5" />
                  <span>Sat</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    blurActiveElement();
                    setRestEndsAt(null);
                  }}
                  className="min-h-[34px] rounded-lg px-2 font-mono text-[11px] font-medium uppercase text-zinc-400 transition-colors hover:text-white active:scale-[0.97]"
                >
                  Preskoči
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Main Bottom Action Row */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isFirstExercise}
            aria-label="Prethodna vježba"
            onClick={() => goToExercise(draft.currentIndex - 1)}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/[0.15] bg-[#0C0C0E] text-white transition-transform duration-100 disabled:pointer-events-none disabled:opacity-30 active:scale-[0.97]"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>

          {isLastExercise ? (
            <button
              type="button"
              onClick={openFinishDialog}
              className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-[#D4FF00] font-display text-lg font-extrabold uppercase tracking-wider text-black volt-segment-glow transition-transform duration-100 active:scale-[0.97]"
            >
              <span>Završi trening</span>
              <Check className="h-5 w-5 stroke-[2.75]" />
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => goToExercise(draft.currentIndex + 1)}
                className={`inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl font-display text-lg font-extrabold uppercase tracking-wider transition-all duration-150 active:scale-[0.97] ${
                  allCurrentSetsCompleted
                    ? 'bg-[#D4FF00] text-black volt-segment-glow'
                    : 'border border-white/20 bg-[#111114] text-white hover:border-white/35'
                }`}
              >
                <span>Sljedeća</span>
                <ArrowRight className="h-5 w-5 stroke-[2.5]" />
              </button>

              <button
                type="button"
                onClick={openFinishDialog}
                aria-label="Završi trening"
                className="inline-flex h-12 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-white/[0.15] bg-[#0C0C0E] px-3 font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-zinc-300 transition-all duration-100 hover:border-red-500/40 hover:text-red-300 active:scale-[0.97]"
              >
                <Square className="h-3 w-3 fill-current" />
                <span>Kraj</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Swap Exercise Sheet */}
      <Dialog open={swapOpen} onOpenChange={setSwapOpen}>
        <DialogContent sheet onOpenAutoFocus={(e) => e.preventDefault()}>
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
                className="flex w-full items-center justify-between rounded-xl border border-white/[0.12] bg-black p-4 text-left transition-transform duration-100 hover:border-[#D4FF00]/50 active:scale-[0.97]"
              >
                <div className="min-w-0 pr-3">
                  <p className="font-semibold text-white">{sub.name}</p>
                  <p className="mt-0.5 text-xs text-zinc-400">
                    {EQUIPMENT_LABELS[sub.equipmentType]} · {sub.breathingCue}
                  </p>
                </div>
                <ArrowLeftRight className="h-4 w-4 shrink-0 text-[#D4FF00]" />
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* Finish Workout Confirmation Sheet */}
      <Dialog open={finishOpen} onOpenChange={setFinishOpen}>
        <DialogContent sheet onOpenAutoFocus={(e) => e.preventDefault()}>
          <DialogHeader>
            <DialogTitle>Završiti i spremiti dosadašnji trening?</DialogTitle>
            <DialogDescription className="font-mono text-[11px] uppercase tracking-[0.1em] tabular-nums">
              {draft.templateName} · {formatDuration(elapsedSeconds)}
            </DialogDescription>
          </DialogHeader>

          <div className="mt-4 space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="workout-note"
                className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-zinc-400"
              >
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
                  'Spremi trening'
                )}
              </Button>
              <Button
                type="button"
                variant="outline"
                className="w-full"
                disabled={saving}
                onClick={() => {
                  blurActiveElement();
                  setFinishOpen(false);
                }}
              >
                Nastavi
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="w-full text-red-400 hover:text-red-300"
                onClick={() => {
                  blurActiveElement();
                  onCancelWorkout();
                }}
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
