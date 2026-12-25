'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Pause,
  Play,
  Plus,
  ShieldCheck,
  Timer,
} from 'lucide-react';
import { LoadStepper } from '@/components/LoadStepper';
import { StatusBadge } from '@/components/StatusBadge';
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
  SYMPTOM_SEVERITY_LABELS,
  SYMPTOM_TYPE_LABELS,
  TRACKING_UNIT_LABELS,
} from '@/labels';
import type {
  ActiveWorkoutDraft,
  Exercise,
  PostCheck,
  SymptomSeverity,
  SymptomType,
  WorkoutLog,
  WorkoutSetLog,
} from '@/types';

interface ActiveWorkoutViewProps {
  draft: ActiveWorkoutDraft;
  exercises: Exercise[];
  workoutLogs: WorkoutLog[];
  onUpdateDraft: (next: ActiveWorkoutDraft) => void;
  onFinishWorkout: (postCheck: PostCheck, note: string) => Promise<void>;
  onCancelWorkout: () => void;
}

const SYMPTOM_TYPES: SymptomType[] = [
  'abdominal_pressure',
  'hip_tingling',
  'dizziness',
  'back_pain',
];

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

  // Elapsed workout timer
  const [elapsedSeconds, setElapsedSeconds] = useState(() =>
    Math.max(0, Math.floor((Date.now() - new Date(draft.startedAt).getTime()) / 1000))
  );

  useEffect(() => {
    const id = setInterval(() => {
      setElapsedSeconds(
        Math.max(0, Math.floor((Date.now() - new Date(draft.startedAt).getTime()) / 1000))
      );
    }, 1000);
    return () => clearInterval(id);
  }, [draft.startedAt]);

  // Automatic rest timer
  const [restRemaining, setRestRemaining] = useState<number | null>(null);
  useEffect(() => {
    if (restRemaining === null || restRemaining <= 0) return;
    const id = setInterval(() => {
      setRestRemaining((prev) => (prev !== null && prev > 1 ? prev - 1 : null));
    }, 1000);
    return () => clearInterval(id);
  }, [restRemaining]);

  // Inline stopwatch for trackingMode === 'seconds'
  const [stopwatchSetIdx, setStopwatchSetIdx] = useState<number | null>(null);
  const [stopwatchSec, setStopwatchSec] = useState(0);

  // Completed sets that the user explicitly tapped to re-expand for editing
  const [expandedCompletedKeys, setExpandedCompletedKeys] = useState<Set<string>>(
    () => new Set()
  );

  useEffect(() => {
    if (stopwatchSetIdx === null) return;
    const id = setInterval(() => {
      setStopwatchSec((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [stopwatchSetIdx]);

  // Dialogs
  const [swapOpen, setSwapOpen] = useState(false);
  const [symptomOpen, setSymptomOpen] = useState(false);
  const [symptomType, setSymptomType] = useState<SymptomType>('abdominal_pressure');
  const [symptomSeverity, setSymptomSeverity] = useState<SymptomSeverity>(1);

  const [postCheckOpen, setPostCheckOpen] = useState(false);
  const [postCheck, setPostCheck] = useState<PostCheck>({
    breathingOk: true,
    backOk: true,
    navelOk: true,
    dizziness: false,
  });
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
      .filter((e): e is Exercise => e !== undefined && e.status !== 'paused');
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
      <div className="flex min-h-dvh flex-col items-center justify-center p-6 text-center">
        <p className="text-sm text-zinc-400">Vježba nije pronađena.</p>
        <Button className="mt-4" onClick={onCancelWorkout}>
          Povratak na Danas
        </Button>
      </div>
    );
  }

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
      setRestRemaining(currentItem.restSeconds);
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
      loadValue: lastSet ? lastSet.loadValue : currentExercise!.defaultLoad,
      value: lastSet ? lastSet.value : currentExercise!.trackingMode === 'seconds' ? 15 : 12,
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
            newEx.equipmentType === 'bodyweight' ? null : (newEx.defaultLoad ?? 0),
          completed: false,
        })),
      };
    });
    setStopwatchSetIdx(null);
    onUpdateDraft({ ...draft, exercises: nextExercises });
    setSwapOpen(false);
  }

  function handleSaveSymptom(andSwap: boolean) {
    const nextDraft: ActiveWorkoutDraft = {
      ...draft,
      symptoms: [
        ...draft.symptoms,
        {
          id: `sym_${Date.now()}`,
          exerciseId: currentExercise!.id,
          createdAt: new Date().toISOString(),
          type: symptomType,
          severity: symptomSeverity,
        },
      ],
    };
    onUpdateDraft(nextDraft);
    setSymptomOpen(false);
    if (andSwap && substitutes.length > 0) {
      setSwapOpen(true);
    }
  }

  function toggleStopwatch(setIdx: number) {
    if (stopwatchSetIdx === setIdx) {
      // Stop and record seconds
      updateSet(setIdx, { value: Math.max(1, stopwatchSec) });
      setStopwatchSetIdx(null);
      setStopwatchSec(0);
    } else {
      setStopwatchSec(0);
      setStopwatchSetIdx(setIdx);
    }
  }

  async function submitFinish() {
    setSaving(true);
    try {
      await onFinishWorkout(postCheck, note);
    } finally {
      setSaving(false);
    }
  }

  const unitLabel = TRACKING_UNIT_LABELS[currentExercise.trackingMode];

  return (
    <div className="min-h-dvh pb-36">
      {/* Fixed Safe-Area Focus Header */}
      <header
        className="fixed top-0 left-1/2 z-40 w-full max-w-md -translate-x-1/2 border-b border-zinc-800 bg-zinc-950/95 px-4 pb-3 backdrop-blur-md"
        style={{ paddingTop: 'calc(env(safe-area-inset-top) + 12px)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
            <Timer className="h-4 w-4" />
            <span className="tabular-nums">{formatDuration(elapsedSeconds)}</span>
            <span className="text-zinc-600">·</span>
            <span className="tabular-nums text-zinc-300">
              Vježba {draft.currentIndex + 1}/{draft.exercises.length}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {substitutes.length > 0 && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setSwapOpen(true)}
                className="min-h-[40px] gap-1.5 px-3.5"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" />
                Zamijeni
              </Button>
            )}
            <Button
              size="sm"
              onClick={() => setPostCheckOpen(true)}
              className="min-h-[40px] px-3.5"
            >
              Završi
            </Button>
          </div>
        </div>

        <div className="mt-2 flex items-center justify-between gap-2">
          <h1 className="text-lg font-bold leading-tight text-zinc-50">
            {currentExercise.name}
          </h1>
          <StatusBadge status={currentExercise.status} />
        </div>
        <p className="mt-0.5 text-xs text-zinc-400">
          {EQUIPMENT_LABELS[currentExercise.equipmentType]}
        </p>
      </header>

      <div
        className="space-y-4 px-4"
        style={{ paddingTop: 'calc(env(safe-area-inset-top) + 132px)' }}
      >
        {/* Green Safety Bar */}
        <div className="rounded-2xl border border-emerald-500/35 bg-emerald-950/40 p-3.5">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-emerald-200">
                {currentExercise.breathingCue}
              </p>
              {currentExercise.setupNote && (
                <p className="text-xs text-emerald-300/80">
                  {currentExercise.setupNote}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Sets List */}
        <div className="space-y-2.5">
          {(() => {
            const firstUncompletedIdx = currentItem.sets.findIndex(
              (s) => !s.completed
            );

            return currentItem.sets.map((set, idx) => {
              const prevSet = previousSetsByNumber.get(set.setNumber);
              const isTimerRunning = stopwatchSetIdx === idx;
              const setKey = `${currentItem.exerciseId}-${set.setNumber}`;
              const isCollapsedCompleted =
                set.completed && !expandedCompletedKeys.has(setKey);
              const isActiveSet = !set.completed && idx === firstUncompletedIdx;

              if (isCollapsedCompleted) {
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

                return (
                  <button
                    key={set.setNumber}
                    type="button"
                    onClick={() => toggleCompletedExpanded(setKey)}
                    aria-label={`Uredi završenu seriju ${set.setNumber}`}
                    className="flex w-full items-center justify-between rounded-2xl border border-emerald-500/20 bg-zinc-900/50 px-3.5 py-2.5 text-left transition-all hover:border-emerald-500/35 active:scale-[0.98]"
                  >
                    <div className="flex items-center gap-2.5 text-xs tabular-nums">
                      <span className="font-semibold text-zinc-400">
                        Serija {set.setNumber}
                      </span>
                      <span className="text-zinc-600">•</span>
                      <span className="font-semibold text-zinc-200">
                        {summaryValue}
                      </span>
                    </div>
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
                      <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                    </span>
                  </button>
                );
              }

              return (
                <div
                  key={set.setNumber}
                  className={`rounded-2xl border transition-all ${
                    set.completed
                      ? 'border-emerald-500/40 bg-emerald-950/20 p-3.5'
                      : isActiveSet
                        ? 'border-emerald-500/45 bg-zinc-900/90 p-4 shadow-sm shadow-emerald-950/30'
                        : 'border-zinc-800/70 bg-zinc-900/55 px-3.5 py-2.5'
                  }`}
                >
                  {/* Header row for expanded completed sets or previous workout reference */}
                  {(set.completed || (isActiveSet && prevSet)) && (
                    <div className="mb-2 flex items-center justify-between gap-2">
                      {prevSet ? (
                        <p className="text-xs font-medium tabular-nums text-zinc-400">
                          {formatPreviousSetReference(
                            prevSet.equipmentType,
                            prevSet.trackingMode,
                            prevSet.loadValue,
                            prevSet.value
                          )}
                        </p>
                      ) : (
                        <span className="text-xs font-medium text-emerald-300">
                          Serija {set.setNumber} · završena
                        </span>
                      )}
                      {set.completed && (
                        <button
                          type="button"
                          onClick={() => toggleCompletedExpanded(setKey)}
                          className="rounded-lg px-2 py-1 text-[11px] font-semibold text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-200 active:scale-[0.98]"
                        >
                          Sažmi
                        </button>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`flex items-center justify-center rounded-xl text-sm font-bold tabular-nums ${
                          isActiveSet
                            ? 'h-9 w-9 bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/35'
                            : 'h-8 w-8 bg-zinc-800 text-zinc-300'
                        }`}
                      >
                        {set.setNumber}
                      </span>

                      <LoadStepper
                        equipmentType={currentExercise.equipmentType}
                        value={set.loadValue}
                        step={currentExercise.loadStep}
                        onChange={(nextLoad) => updateSet(idx, { loadValue: nextLoad })}
                      />
                    </div>

                    <div className="flex items-center gap-2">
                      {/* Inline stopwatch for timed holds */}
                      {currentExercise.trackingMode === 'seconds' && (
                        <button
                          type="button"
                          onClick={() => toggleStopwatch(idx)}
                          className={`flex h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-transform active:scale-[0.98] ${
                            isTimerRunning
                              ? 'border-amber-500 bg-amber-500/20 text-amber-300'
                              : 'border-zinc-700 bg-zinc-800 text-zinc-200'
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

                      {/* Value input (reps or seconds) */}
                      <div className="flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-950 px-2">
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
                          className="h-11 w-12 bg-transparent text-center text-base font-bold tabular-nums text-zinc-50 focus:outline-none"
                        />
                        <span className="pr-1 text-xs font-medium text-zinc-400">
                          {unitLabel}
                        </span>
                      </div>

                      {/* Complete set button */}
                      <button
                        type="button"
                        onClick={() => toggleSetCompleted(idx)}
                        aria-label={set.completed ? 'Odznači seriju' : 'Označi seriju završenom'}
                        className={`flex h-11 w-12 items-center justify-center rounded-xl border transition-all active:scale-95 ${
                          set.completed
                            ? 'border-emerald-400 bg-emerald-500 text-zinc-950'
                            : isActiveSet
                              ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                              : 'border-zinc-700 bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                        }`}
                      >
                        <Check className="h-5 w-5 stroke-[2.5]" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            });
          })()}
        </div>

        <Button variant="outline" className="w-full" onClick={addExtraSet}>
          <Plus className="h-4 w-4" />
          Dodaj seriju
        </Button>

        {/* Exercise prev / next navigation */}
        <div className="flex items-center justify-between gap-3 pt-2">
          <Button
            variant="secondary"
            className="flex-1"
            disabled={draft.currentIndex === 0}
            onClick={() => {
              setStopwatchSetIdx(null);
              onUpdateDraft({
                ...draft,
                currentIndex: Math.max(0, draft.currentIndex - 1),
              });
            }}
          >
            <ChevronLeft className="h-4 w-4" />
            Prethodna
          </Button>
          <Button
            variant="secondary"
            className="flex-1"
            disabled={draft.currentIndex >= draft.exercises.length - 1}
            onClick={() => {
              setStopwatchSetIdx(null);
              onUpdateDraft({
                ...draft,
                currentIndex: Math.min(
                  draft.exercises.length - 1,
                  draft.currentIndex + 1
                ),
              });
            }}
          >
            Sljedeća
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        {/* Fixed subtle amber symptom button */}
        <div className="pt-2">
          <Button
            variant="amber"
            className="w-full"
            onClick={() => setSymptomOpen(true)}
          >
            <AlertTriangle className="h-4 w-4" />
            Prijavi simptom
          </Button>
        </div>
      </div>

      {/* Automatic Rest Timer Bar */}
      {restRemaining !== null && (
        <div
          className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-md border-t border-emerald-500/30 bg-zinc-900/95 px-4 pt-3 backdrop-blur-md"
          style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                Odmor između serija
              </p>
              <p className="text-2xl font-bold tabular-nums text-zinc-50">
                {formatDuration(restRemaining)}
              </p>
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setRestRemaining((prev) => (prev ?? 0) + 30)}
              >
                +30s
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setRestRemaining(null)}
              >
                Preskoči
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Swap Exercise Sheet */}
      <Dialog open={swapOpen} onOpenChange={setSwapOpen}>
        <DialogContent sheet>
          <DialogHeader>
            <DialogTitle>Zamijeni vježbu</DialogTitle>
            <DialogDescription>
              Odaberi sigurnu zamjenu za {currentExercise.name}.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 space-y-2.5">
            {substitutes.map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => swapCurrentExercise(sub)}
                className="flex w-full items-center justify-between rounded-2xl border border-zinc-800/70 bg-zinc-950 p-4 text-left transition-transform hover:border-emerald-500/50 active:scale-[0.98]"
              >
                <div>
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

      {/* Symptom Bottom Sheet */}
      <Dialog open={symptomOpen} onOpenChange={setSymptomOpen}>
        <DialogContent sheet>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-300">
              <AlertTriangle className="h-5 w-5" />
              Prijavi simptom
            </DialogTitle>
            <DialogDescription>
              Zabilježi nelagodu za vježbu: {currentExercise.name}
            </DialogDescription>
          </DialogHeader>

          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-2 gap-2">
              {SYMPTOM_TYPES.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setSymptomType(t)}
                  className={`min-h-[48px] rounded-xl border px-3 py-2 text-left text-xs font-semibold ${
                    symptomType === t
                      ? 'border-amber-500 bg-amber-500/20 text-amber-200'
                      : 'border-zinc-800 bg-zinc-950 text-zinc-300'
                  }`}
                >
                  {SYMPTOM_TYPE_LABELS[t]}
                </button>
              ))}
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-medium text-zinc-400">Intenzitet</p>
              <div className="grid grid-cols-3 gap-2">
                {([1, 2, 3] as SymptomSeverity[]).map((sev) => (
                  <button
                    key={sev}
                    type="button"
                    onClick={() => setSymptomSeverity(sev)}
                    className={`min-h-[44px] rounded-xl border text-xs font-bold ${
                      symptomSeverity === sev
                        ? sev === 3
                          ? 'border-red-500 bg-red-500/25 text-red-200'
                          : 'border-amber-500 bg-amber-500/25 text-amber-200'
                        : 'border-zinc-800 bg-zinc-950 text-zinc-300'
                    }`}
                  >
                    {sev} · {SYMPTOM_SEVERITY_LABELS[sev]}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              {symptomSeverity >= 2 && substitutes.length > 0 && (
                <Button
                  variant="amber"
                  onClick={() => handleSaveSymptom(true)}
                  className="w-full"
                >
                  Spremi i zamijeni vježbu
                </Button>
              )}
              <Button onClick={() => handleSaveSymptom(false)} className="w-full">
                Spremi simptom
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Post-Check Dialog */}
      <Dialog open={postCheckOpen} onOpenChange={setPostCheckOpen}>
        <DialogContent sheet>
          <DialogHeader>
            <DialogTitle>Završna provjera (Post-Check)</DialogTitle>
            <DialogDescription>
              Brza provjera stanja prije spremanja treninga.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-4 space-y-3">
            {[
              { key: 'breathingOk' as const, label: 'Disanje OK' },
              { key: 'backOk' as const, label: 'Leđa OK' },
              { key: 'navelOk' as const, label: 'Pupak OK' },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() =>
                  setPostCheck((prev) => ({ ...prev, [item.key]: !prev[item.key] }))
                }
                className="flex min-h-[48px] w-full items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950 px-4"
              >
                <span className="text-sm font-medium text-zinc-100">{item.label}</span>
                <span
                  className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                    postCheck[item.key]
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-red-500/20 text-red-300'
                  }`}
                >
                  {postCheck[item.key] ? 'Da' : 'Ne'}
                </span>
              </button>
            ))}

            <button
              type="button"
              onClick={() =>
                setPostCheck((prev) => ({ ...prev, dizziness: !prev.dizziness }))
              }
              className="flex min-h-[48px] w-full items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950 px-4"
            >
              <span className="text-sm font-medium text-zinc-100">Vrtoglavica</span>
              <span
                className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                  !postCheck.dizziness
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-red-500/20 text-red-300'
                }`}
              >
                {postCheck.dizziness ? 'Da' : 'Ne'}
              </span>
            </button>

            <div className="space-y-1.5">
              <label htmlFor="workout-note" className="text-xs font-medium text-zinc-300">
                Bilješka (opcionalno)
              </label>
              <Textarea
                id="workout-note"
                placeholder="Kako je prošao trening, položaj sjedala, osjećaj..."
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-2 pt-1">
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
                Odustani od treninga (bez spremanja)
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
