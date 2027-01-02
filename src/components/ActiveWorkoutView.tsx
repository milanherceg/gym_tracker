'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  closestCenter,
  DndContext,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Check,
  GripVertical,
  ListOrdered,
  Loader2,
  Minus,
  Pause,
  Play,
  Plus,
  ShieldCheck,
  Square,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { ExerciseAnalyticsSheet } from '@/components/ExerciseAnalyticsSheet';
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
  isBilateralSimultaneousExercise,
  TRACKING_UNIT_LABELS,
} from '@/labels';
import { blurActiveElement } from '@/lib/utils';
import type {
  ActiveWorkoutDraft,
  ActiveWorkoutExerciseState,
  EquipmentType,
  Exercise,
  LastExercisePerformanceMap,
  WorkoutLog,
  WorkoutSetLog,
} from '@/types';

interface ActiveWorkoutViewProps {
  draft: ActiveWorkoutDraft;
  exercises: Exercise[];
  workoutLogs: WorkoutLog[];
  lastPerformance: LastExercisePerformanceMap;
  onUpdateDraft: (next: ActiveWorkoutDraft) => void;
  onFinishWorkout: (note: string) => Promise<void>;
  onCancelWorkout: () => void;
}

function formatCompactNum(val: number | null): string {
  const num = val ?? 0;
  return Number.isInteger(num) ? String(num) : String(Number(num.toFixed(1)));
}

function formatCompactSetSummary(
  set: WorkoutSetLog,
  equipmentTypeOverride?: EquipmentType
): string {
  const secSuffix = set.trackingMode === 'seconds' ? 's' : '';
  const eqType = equipmentTypeOverride ?? set.equipmentType;
  if (eqType === 'bodyweight') {
    return `${set.value}${secSuffix}`;
  }
  return `${formatCompactNum(set.loadValue)}×${set.value}${secSuffix}`;
}

interface SortableWorkoutExerciseRowProps {
  item: ActiveWorkoutExerciseState;
  index: number;
  name: string;
  isActive: boolean;
  onSelect: () => void;
}

function SortableWorkoutExerciseRow({
  item,
  index,
  name,
  isActive,
  onSelect,
}: SortableWorkoutExerciseRowProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id });

  const doneCount = item.sets.filter((s) => s.completed).length;
  const totalCount = item.sets.length;
  const allDone = totalCount > 0 && doneCount === totalCount;

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={onSelect}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect();
        }
      }}
      className={`touch-drag-item select-none flex w-full cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors ${
        isDragging
          ? 'relative z-20 touch-none border-[#D4FF00] bg-[#141418] shadow-[0_0_20px_rgba(212,255,0,0.22)]'
          : isActive
            ? 'border-[#D4FF00]/55 bg-[#D4FF00]/[0.06]'
            : 'border-white/[0.12] bg-black hover:border-white/25'
      }`}
    >
      <GripVertical
        aria-hidden="true"
        className={`h-4 w-4 shrink-0 ${isDragging ? 'text-[#D4FF00]' : 'text-zinc-600'}`}
      />
      <span
        className={`w-5 shrink-0 font-mono text-[11px] font-bold tabular-nums ${
          allDone || isActive ? 'text-[#D4FF00]' : 'text-zinc-500'
        }`}
      >
        {String(index + 1).padStart(2, '0')}
      </span>
      <span className="min-w-0 flex-1 truncate text-sm font-semibold text-white">
        {name}
      </span>
      <span
        className={`shrink-0 font-mono text-[11px] font-bold uppercase tabular-nums ${
          allDone
            ? 'text-[#D4FF00]'
            : isActive
              ? 'text-white'
              : 'text-zinc-500'
        }`}
      >
        {allDone ? `${doneCount}/${totalCount} ✓` : isActive ? 'Aktivna' : `${doneCount}/${totalCount}`}
      </span>
    </div>
  );
}

export function ActiveWorkoutView({
  draft,
  exercises,
  workoutLogs,
  lastPerformance,
  onUpdateDraft,
  onFinishWorkout,
  onCancelWorkout,
}: ActiveWorkoutViewProps) {
  const exerciseMap = useMemo(
    () => new Map(exercises.map((e) => [e.id, e])),
    [exercises]
  );

  const mainRef = useRef<HTMLElement | null>(null);

  // Pause / resume persisted state
  const isPaused = Boolean(draft.isPaused);
  const pausedAt = draft.pausedAt ?? null;
  const accumulatedPausedMs = draft.accumulatedPausedMs ?? 0;
  const pausedRestRemaining = draft.pausedRestRemaining ?? null;

  const startedAtMs = useMemo(
    () => new Date(draft.startedAt).getTime(),
    [draft.startedAt]
  );

  const computeElapsedSeconds = () => {
    const effectiveNow = isPaused && pausedAt ? pausedAt : Date.now();
    const elapsedMs = Math.max(0, effectiveNow - startedAtMs - accumulatedPausedMs);
    return Math.floor(elapsedMs / 1000);
  };

  // Elapsed workout timer (Date.now() timestamp based, freezes cleanly when paused)
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(computeElapsedSeconds);

  useEffect(() => {
    const syncElapsed = () => {
      const effectiveNow = isPaused && pausedAt ? pausedAt : Date.now();
      const elapsedMs = Math.max(0, effectiveNow - startedAtMs - accumulatedPausedMs);
      setElapsedSeconds(Math.floor(elapsedMs / 1000));
    };
    syncElapsed();
    if (isPaused) return;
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
  }, [startedAtMs, isPaused, pausedAt, accumulatedPausedMs]);

  // Automatic rest timer (Date.now() timestamp based for iOS backgrounding)
  const [restEndsAt, setRestEndsAt] = useState<number | null>(null);
  const [restRemaining, setRestRemaining] = useState<number | null>(null);
  const [restTotalSeconds, setRestTotalSeconds] = useState<number>(60);

  useEffect(() => {
    if (isPaused || restEndsAt === null) {
      if (restEndsAt === null) setRestRemaining(null);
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
  }, [restEndsAt, isPaused]);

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

  // Resolve active exercise by stable unique session item ID (survives drag reorder)
  const resolvedIndex = useMemo(() => {
    if (draft.activeExerciseItemId) {
      const found = draft.exercises.findIndex(
        (ex) => ex.id === draft.activeExerciseItemId
      );
      if (found >= 0) return found;
    }
    return Math.max(0, Math.min(draft.exercises.length - 1, draft.currentIndex));
  }, [draft.exercises, draft.activeExerciseItemId, draft.currentIndex]);

  const currentItem = draft.exercises[resolvedIndex];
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

  // Reset active set focus only when switching to a different item ID or swapping exercise
  useEffect(() => {
    if (advanceTimerRef.current) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    setEditingReps(false);
    const firstOpen = currentItem?.sets.findIndex((s) => !s.completed) ?? -1;
    setActiveSetIdx(firstOpen >= 0 ? firstOpen : 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentItem?.id, currentItem?.exerciseId]);

  // Dialogs
  const [listOpen, setListOpen] = useState(false);
  const [swapOpen, setSwapOpen] = useState(false);
  const [finishOpen, setFinishOpen] = useState(false);
  const [analyticsOpen, setAnalyticsOpen] = useState(false);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  // Drag-and-drop sensors (long-press on touch, small move threshold on mouse)
  const sensors = useSensors(
    useSensor(TouchSensor, {
      activationConstraint: { delay: 250, tolerance: 6 },
    }),
    useSensor(MouseSensor, {
      activationConstraint: { distance: 6 },
    })
  );

  const substitutes = useMemo(() => {
    if (!currentExercise) return [];
    return currentExercise.substituteIds
      .map((id) => exerciseMap.get(id))
      .filter((e): e is Exercise => e !== undefined);
  }, [currentExercise, exerciseMap]);

  // Previous workout reference per set number (prefer smart recall map, fallback to workoutLogs)
  const previousSetsByNumber = useMemo(() => {
    const map = new Map<number, { loadValue: number | null; value: number }>();
    if (!currentExercise) return map;

    const recalled = lastPerformance[currentExercise.id];
    if (recalled && recalled.length > 0) {
      for (const s of recalled) {
        map.set(s.setNumber, { loadValue: s.loadValue, value: s.value });
      }
      return map;
    }

    for (const log of workoutLogs) {
      const matching = log.sets.filter(
        (s) => s.exerciseId === currentExercise.id && s.completed
      );
      if (matching.length > 0) {
        for (const s of matching) {
          map.set(s.setNumber, { loadValue: s.loadValue, value: s.value });
        }
        break;
      }
    }
    return map;
  }, [lastPerformance, workoutLogs, currentExercise]);

  if (!currentItem || !currentExercise) {
    return (
      <div className="fixed inset-0 z-20 flex flex-col items-center justify-center bg-black p-6 text-center">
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
  const isFirstExercise = resolvedIndex === 0;
  const isLastExercise = resolvedIndex >= totalExercises - 1;
  const safeSetIdx = Math.min(activeSetIdx, Math.max(0, currentItem.sets.length - 1));
  const activeSet = currentItem.sets[safeSetIdx];
  const prevSet = previousSetsByNumber.get(activeSet.setNumber);
  const isTimerRunning = stopwatchSetIdx === safeSetIdx;
  const canDeleteSet = currentItem.sets.length > 1;
  const allCurrentSetsCompleted = currentItem.sets.every((s) => s.completed);
  const unitLabel = TRACKING_UNIT_LABELS[currentExercise.trackingMode];
  const resolvedLoadStep =
    currentExercise.equipmentType === 'dumbbell'
      ? 1
      : currentExercise.loadStep > 0
        ? currentExercise.loadStep
        : 5;
  const displayedRestRemaining = isPaused
    ? pausedRestRemaining && pausedRestRemaining > 0
      ? pausedRestRemaining
      : null
    : restRemaining;
  const restProgressPct =
    displayedRestRemaining !== null && restTotalSeconds > 0
      ? Math.max(0, Math.min(100, (displayedRestRemaining / restTotalSeconds) * 100))
      : 0;

  function updateSet(setIdx: number, patch: Partial<WorkoutSetLog>) {
    const nextExercises = draft.exercises.map((exState, idx) => {
      if (idx !== resolvedIndex) return exState;
      const nextSets = exState.sets.map((s, sIdx) =>
        sIdx === setIdx ? { ...s, ...patch } : s
      );
      return { ...exState, sets: nextSets };
    });
    onUpdateDraft({
      ...draft,
      currentIndex: resolvedIndex,
      activeExerciseItemId: currentItem.id,
      exercises: nextExercises,
    });
  }

  function handlePauseWorkout() {
    blurActiveElement();
    const now = Date.now();
    const frozenRest =
      restEndsAt !== null ? Math.max(0, Math.ceil((restEndsAt - now) / 1000)) : null;
    setRestEndsAt(null);
    setRestRemaining(null);
    onUpdateDraft({
      ...draft,
      isPaused: true,
      pausedAt: now,
      pausedRestRemaining: frozenRest && frozenRest > 0 ? frozenRest : null,
    });
  }

  function handleResumeWorkout() {
    blurActiveElement();
    const now = Date.now();
    const addedPauseMs = pausedAt ? Math.max(0, now - pausedAt) : 0;
    const nextAccumulated = accumulatedPausedMs + addedPauseMs;
    if (pausedRestRemaining && pausedRestRemaining > 0) {
      setRestTotalSeconds((prev) => Math.max(prev, pausedRestRemaining));
      setRestEndsAt(now + pausedRestRemaining * 1000);
    }
    onUpdateDraft({
      ...draft,
      isPaused: false,
      pausedAt: null,
      accumulatedPausedMs: nextAccumulated,
      pausedRestRemaining: null,
    });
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
    const nextExercises = draft.exercises.map((exState, idx) => {
      if (idx !== resolvedIndex) return exState;
      const nextSets = exState.sets.map((s, sIdx) =>
        sIdx === safeSetIdx ? { ...s, completed: nextCompleted } : s
      );
      return { ...exState, sets: nextSets };
    });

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

      const safeSec = Math.max(1, currentItem.restSeconds);
      setRestTotalSeconds(safeSec);

      if (isPaused) {
        onUpdateDraft({
          ...draft,
          currentIndex: resolvedIndex,
          activeExerciseItemId: currentItem.id,
          exercises: nextExercises,
          pausedRestRemaining: safeSec,
        });
      } else {
        setRestEndsAt(Date.now() + safeSec * 1000);
        onUpdateDraft({
          ...draft,
          currentIndex: resolvedIndex,
          activeExerciseItemId: currentItem.id,
          exercises: nextExercises,
        });
      }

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
    } else {
      onUpdateDraft({
        ...draft,
        currentIndex: resolvedIndex,
        activeExerciseItemId: currentItem.id,
        exercises: nextExercises,
      });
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
      idx === resolvedIndex
        ? { ...exState, sets: [...exState.sets, newSet] }
        : exState
    );
    onUpdateDraft({
      ...draft,
      currentIndex: resolvedIndex,
      activeExerciseItemId: currentItem.id,
      exercises: nextExercises,
    });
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
      if (idx !== resolvedIndex) return exState;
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

    onUpdateDraft({
      ...draft,
      currentIndex: resolvedIndex,
      activeExerciseItemId: currentItem.id,
      exercises: nextExercises,
    });
    setActiveSetIdx(Math.min(setIdx, currentItem.sets.length - 2));
  }

  function openListDialog() {
    blurActiveElement();
    setListOpen(true);
  }

  function openSwapDialog() {
    blurActiveElement();
    setSwapOpen(true);
  }

  function openFinishDialog() {
    blurActiveElement();
    setFinishOpen(true);
  }

  function handleReorderExercises(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = draft.exercises.findIndex((ex) => ex.id === active.id);
    const newIndex = draft.exercises.findIndex((ex) => ex.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;

    const reordered = arrayMove(draft.exercises, oldIndex, newIndex);
    const nextActiveIndex = reordered.findIndex((ex) => ex.id === currentItem.id);
    onUpdateDraft({
      ...draft,
      exercises: reordered,
      activeExerciseItemId: currentItem.id,
      currentIndex: nextActiveIndex >= 0 ? nextActiveIndex : 0,
    });
  }

  function swapCurrentExercise(newEx: Exercise) {
    blurActiveElement();
    clearPendingTimers();
    const recalled = lastPerformance[newEx.id];
    const nextExercises = draft.exercises.map((exState, idx) => {
      if (idx !== resolvedIndex) return exState;
      const nextSets: WorkoutSetLog[] =
        recalled && recalled.length > 0
          ? recalled.map((prevSet, i) => ({
              exerciseId: newEx.id,
              setNumber: i + 1,
              equipmentType: newEx.equipmentType,
              trackingMode: newEx.trackingMode,
              loadValue:
                newEx.equipmentType === 'bodyweight'
                  ? null
                  : (prevSet.loadValue ?? newEx.defaultLoad ?? 20),
              value: prevSet.value,
              completed: false,
            }))
          : exState.sets.map((s) => ({
              ...s,
              exerciseId: newEx.id,
              equipmentType: newEx.equipmentType,
              trackingMode: newEx.trackingMode,
              loadValue:
                newEx.equipmentType === 'bodyweight'
                  ? null
                  : (newEx.defaultLoad ?? 20),
              completed: false,
            }));
      return {
        ...exState,
        exerciseId: newEx.id,
        sets: nextSets,
      };
    });
    setStopwatchSetIdx(null);
    setStopwatchStartedAt(null);
    setStopwatchSec(0);
    setEditingReps(false);
    setActiveSetIdx(0);
    onUpdateDraft({
      ...draft,
      currentIndex: resolvedIndex,
      activeExerciseItemId: currentItem.id,
      exercises: nextExercises,
    });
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
    const targetItem = draft.exercises[clamped];
    setStopwatchSetIdx(null);
    setStopwatchStartedAt(null);
    setStopwatchSec(0);
    setEditingReps(false);
    onUpdateDraft({
      ...draft,
      currentIndex: clamped,
      activeExerciseItemId: targetItem?.id,
    });
    mainRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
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
    ? currentExercise.equipmentType === 'bodyweight'
      ? `Zadnji put: ${prevSet.value}${currentExercise.trackingMode === 'seconds' ? 's' : ` ${unitLabel}`}`
      : `Zadnji put: ${formatCompactNum(prevSet.loadValue)}×${prevSet.value}${currentExercise.trackingMode === 'seconds' ? 's' : ''}`
    : null;

  return (
    <div className="fixed inset-0 z-20 flex justify-center overflow-hidden bg-black">
      <div className="flex h-full w-full max-w-md flex-col overflow-hidden bg-black">
        {/* Ultra-Compact 2-Row Safe-Area Header */}
        <header
          className="shrink-0 border-b border-white/[0.12] bg-black px-4 pb-3"
          style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 12px)' }}
        >
          {/* Row 1: 01/06 + Live Stopwatch (with inline PAUZIRANO) + [Pause] [List] [Analytics] [Swap?] */}
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="shrink-0 font-mono text-xs font-bold tabular-nums tracking-[0.12em] text-zinc-400">
                <span className="text-white">
                  {String(resolvedIndex + 1).padStart(2, '0')}
                </span>
                /{String(totalExercises).padStart(2, '0')}
              </span>

              <div
                aria-label="Trajanje treninga"
                className="flex min-w-0 items-center gap-1.5"
              >
                <span
                  aria-hidden="true"
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    isPaused ? 'bg-amber-400' : 'animate-pulse bg-[#D4FF00]'
                  }`}
                />
                <span
                  className={`font-mono font-bold leading-none tabular-nums tracking-tight ${
                    isPaused ? 'text-xl text-amber-300 sm:text-2xl' : 'text-2xl text-white'
                  }`}
                >
                  {formatDuration(elapsedSeconds)}
                </span>
                {isPaused && (
                  <span className="shrink-0 rounded border border-amber-400/40 bg-amber-400/12 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-[0.1em] text-amber-300">
                    PAUZIRANO
                  </span>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={isPaused ? handleResumeWorkout : handlePauseWorkout}
                aria-label={isPaused ? 'Nastavi trening' : 'Pauziraj trening'}
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-transform duration-100 active:scale-[0.95] ${
                  isPaused
                    ? 'border-[#D4FF00]/60 bg-[#D4FF00]/15 text-[#D4FF00]'
                    : 'border-white/15 bg-[#0C0C0E] text-white hover:border-white/30'
                }`}
              >
                {isPaused ? (
                  <Play className="h-4 w-4 fill-current" />
                ) : (
                  <Pause className="h-4 w-4" />
                )}
              </button>

              <button
                type="button"
                onClick={openListDialog}
                aria-label="Popis vježbi"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-[#0C0C0E] text-white transition-transform duration-100 hover:border-white/30 active:scale-[0.95]"
              >
                <ListOrdered className="h-4 w-4 text-[#D4FF00]" />
              </button>

              <button
                type="button"
                onClick={() => {
                  blurActiveElement();
                  setAnalyticsOpen(true);
                }}
                aria-label="Napredak vježbe"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-[#0C0C0E] text-white transition-transform duration-100 hover:border-white/30 active:scale-[0.95]"
              >
                <TrendingUp className="h-4 w-4 text-[#D4FF00]" />
              </button>

              {substitutes.length > 0 && (
                <button
                  type="button"
                  onClick={openSwapDialog}
                  aria-label="Zamijeni vježbu"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-[#0C0C0E] text-zinc-200 transition-transform duration-100 hover:border-white/30 active:scale-[0.95]"
                >
                  <ArrowLeftRight className="h-4 w-4 text-[#D4FF00]" />
                </button>
              )}
            </div>
          </div>

          {/* Row 2: Condensed Exercise Title + Thin Volt Segmented Bar */}
          <h1 className="line-clamp-2 font-display text-2xl font-extrabold uppercase leading-tight tracking-tight text-white sm:text-3xl">
            {currentExercise.name}
          </h1>
          <div className="mt-2 flex gap-1" aria-hidden="true">
            {draft.exercises.map((exState, idx) => {
              const done =
                exState.sets.length > 0 && exState.sets.every((s) => s.completed);
              const isCurrent = idx === resolvedIndex;
              return (
                <span
                  key={exState.id}
                  className={`h-1 flex-1 rounded-[1px] transition-colors ${
                    done
                      ? 'bg-[#D4FF00] volt-segment-glow'
                      : isCurrent
                        ? 'bg-white'
                        : 'bg-white/[0.12]'
                  }`}
                />
              );
            })}
          </div>
        </header>

        {/* Center Stage */}
        <main
          ref={mainRef}
          className="min-h-0 flex-1 space-y-2.5 overflow-y-auto overscroll-contain px-4 py-2.5"
        >
          {/* Sleek One-Tap Resume Banner when Paused */}
          {isPaused && (
            <button
              type="button"
              onClick={handleResumeWorkout}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#D4FF00] font-display text-base font-extrabold uppercase tracking-wider text-black volt-segment-glow transition-transform duration-100 active:scale-[0.98]"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>NASTAVI TRENING</span>
            </button>
          )}

          {/* Compact Horizontal Set Pill Strip */}
          <div
            className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5"
            role="tablist"
            aria-label="Serije vježbe"
          >
            {currentItem.sets.map((set, idx) => {
              const isSelected = idx === safeSetIdx;
              const summary = formatCompactSetSummary(
                set,
                currentExercise.equipmentType
              );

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
                  key={`${currentItem.id}-pill-${set.setNumber}`}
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
            className={`rounded-2xl border bg-[#0C0C0E] p-3.5 transition-colors ${
              confirmPulse
                ? 'volt-confirm-pulse border-[#D4FF00]/60'
                : activeSet.completed
                  ? 'border-[#D4FF00]/35'
                  : 'border-white/[0.12]'
            }`}
          >
            <div
              key={`${currentItem.id}-${safeSetIdx}`}
              className="stage-enter space-y-3"
            >
              {/* Stage Top Row: Serija X / Y + Zadnji put + Delete */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-0.5">
                  <span className="font-mono text-xs font-bold uppercase tracking-[0.16em] tabular-nums text-[#D4FF00]">
                    Serija {activeSet.setNumber} / {currentItem.sets.length}
                  </span>
                  {prevRefText && (
                    <span className="truncate font-mono text-[10px] tracking-[0.06em] tabular-nums text-zinc-500">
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
                  key={`${currentItem.id}-${currentItem.exerciseId}-${activeSet.setNumber}`}
                  equipmentType={currentExercise.equipmentType}
                  value={activeSet.loadValue}
                  step={resolvedLoadStep}
                  defaultValue={currentExercise.defaultLoad}
                  unitHint={
                    isBilateralSimultaneousExercise(currentExercise)
                      ? 'kg • obje ruke'
                      : undefined
                  }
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
                className={`inline-flex h-13 w-full items-center justify-center gap-2 rounded-xl font-display text-xl font-extrabold uppercase tracking-wider transition-transform duration-100 active:scale-[0.97] ${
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
          <div className="rounded-xl border border-white/[0.1] bg-[#0C0C0E] px-3.5 py-2">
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

        {/* Bottom Dock (Flush to Physical Bottom Edge) */}
        <div
          className="w-full shrink-0 border-t border-white/[0.12] bg-[#08080A] px-4 pt-2.5"
          style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 10px)' }}
        >
          {/* Compact Docked Rest Timer Strip */}
          {displayedRestRemaining !== null && (
            <div
              className={`relative mb-2.5 overflow-hidden rounded-xl border bg-[#0C0C0E] px-3.5 py-2 ${
                isPaused ? 'border-amber-400/40' : 'border-[#D4FF00]/35'
              }`}
            >
              <div
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-[2px] bg-white/[0.08]"
              >
                <div
                  className={`h-full transition-[width] duration-200 ease-linear ${
                    isPaused ? 'bg-amber-400' : 'bg-[#D4FF00] volt-segment-glow'
                  }`}
                  style={{ width: `${restProgressPct}%` }}
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-baseline gap-2">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-400">
                    Odmor
                  </span>
                  <span
                    className={`font-mono text-xl font-bold leading-none tabular-nums ${
                      isPaused ? 'text-amber-300' : 'text-[#D4FF00]'
                    }`}
                  >
                    {formatDuration(displayedRestRemaining)}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      blurActiveElement();
                      if (isPaused) {
                        const nextFrozen = (pausedRestRemaining ?? 0) + 30;
                        setRestTotalSeconds((prev) => Math.max(prev + 30, nextFrozen));
                        onUpdateDraft({ ...draft, pausedRestRemaining: nextFrozen });
                      } else {
                        setRestTotalSeconds((prev) => prev + 30);
                        setRestEndsAt((prev) => (prev ?? Date.now()) + 30 * 1000);
                      }
                    }}
                    className="min-h-[32px] rounded-lg border border-white/[0.12] bg-black px-2.5 font-mono text-xs font-bold tabular-nums text-white transition-transform duration-100 active:scale-[0.97]"
                  >
                    +30s
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      blurActiveElement();
                      if (isPaused) {
                        onUpdateDraft({ ...draft, pausedRestRemaining: null });
                      } else {
                        setRestEndsAt(null);
                      }
                    }}
                    className="min-h-[32px] rounded-lg px-2 font-mono text-[11px] font-medium uppercase text-zinc-400 transition-colors hover:text-white active:scale-[0.97]"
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
              onClick={() => goToExercise(resolvedIndex - 1)}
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
                  onClick={() => goToExercise(resolvedIndex + 1)}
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
      </div>

      {/* Exercise List Sheet with Long-Press Drag-and-Drop Reordering */}
      <Dialog open={listOpen} onOpenChange={setListOpen}>
        <DialogContent sheet onOpenAutoFocus={(e) => e.preventDefault()}>
          <DialogHeader>
            <DialogTitle>Popis vježbi</DialogTitle>
            <DialogDescription>
              Drži prst na vježbi za promjenu redoslijeda
            </DialogDescription>
          </DialogHeader>

          <div className="mt-4 space-y-2">
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragStart={() => {
                if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
                  navigator.vibrate(20);
                }
              }}
              onDragEnd={handleReorderExercises}
            >
              <SortableContext
                items={draft.exercises.map((e) => e.id)}
                strategy={verticalListSortingStrategy}
              >
                {draft.exercises.map((exState, idx) => {
                  const ex = exerciseMap.get(exState.exerciseId);
                  return (
                    <SortableWorkoutExerciseRow
                      key={exState.id}
                      item={exState}
                      index={idx}
                      name={ex?.name ?? exState.exerciseId}
                      isActive={exState.id === currentItem.id}
                      onSelect={() => {
                        goToExercise(idx);
                        setListOpen(false);
                      }}
                    />
                  );
                })}
              </SortableContext>
            </DndContext>
          </div>
        </DialogContent>
      </Dialog>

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

      {/* Mid-Workout Analytics Quick Peek Sheet (preserves active workout state) */}
      <ExerciseAnalyticsSheet
        exercise={analyticsOpen ? currentExercise : null}
        workoutLogs={workoutLogs}
        onClose={() => setAnalyticsOpen(false)}
      />
    </div>
  );
}
