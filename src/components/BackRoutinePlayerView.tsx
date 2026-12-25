'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  FastForward,
  Pause,
  Play,
  Shield,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { BACK_ROUTINE } from '@/data/backRoutine';
import { formatDuration } from '@/labels';
import { playStretchChime, unlockStretchAudio } from '@/lib/stretch-audio';
import { blurActiveElement } from '@/lib/utils';

interface BackRoutinePlayerViewProps {
  onCompleteRoutine: (durationSeconds: number) => Promise<void>;
  onExit: () => void;
}

type Side = 'left' | 'right' | 'both';
type PlayerStatus = 'ready' | 'running' | 'paused';

interface BackRoutineStep {
  kind: 'hold' | 'rest';
  exerciseIndex: number;
  holdNumber: number;
  side: Side;
  durationSeconds: number;
  isExerciseChange: boolean;
}

const EXERCISE_TRANSITION_SECONDS = 8;
const CIRCLE_RADIUS = 76;
const CIRCLE_CIRCUMFERENCE = 2 * Math.PI * CIRCLE_RADIUS;

function buildBackRoutineSteps(): BackRoutineStep[] {
  const steps: BackRoutineStep[] = [];

  BACK_ROUTINE.forEach((ex, exIdx) => {
    for (let h = 1; h <= ex.holds; h++) {
      if (ex.hasSides) {
        steps.push({
          kind: 'hold',
          exerciseIndex: exIdx,
          holdNumber: h,
          side: 'left',
          durationSeconds: ex.holdSeconds,
          isExerciseChange: false,
        });
        steps.push({
          kind: 'rest',
          exerciseIndex: exIdx,
          holdNumber: h,
          side: 'right',
          durationSeconds: ex.restSeconds,
          isExerciseChange: false,
        });
        steps.push({
          kind: 'hold',
          exerciseIndex: exIdx,
          holdNumber: h,
          side: 'right',
          durationSeconds: ex.holdSeconds,
          isExerciseChange: false,
        });
        if (h < ex.holds) {
          steps.push({
            kind: 'rest',
            exerciseIndex: exIdx,
            holdNumber: h + 1,
            side: 'left',
            durationSeconds: ex.restSeconds,
            isExerciseChange: false,
          });
        }
      } else {
        steps.push({
          kind: 'hold',
          exerciseIndex: exIdx,
          holdNumber: h,
          side: 'both',
          durationSeconds: ex.holdSeconds,
          isExerciseChange: false,
        });
        if (h < ex.holds) {
          steps.push({
            kind: 'rest',
            exerciseIndex: exIdx,
            holdNumber: h + 1,
            side: 'both',
            durationSeconds: ex.restSeconds,
            isExerciseChange: false,
          });
        }
      }
    }

    if (exIdx < BACK_ROUTINE.length - 1) {
      const nextEx = BACK_ROUTINE[exIdx + 1];
      steps.push({
        kind: 'rest',
        exerciseIndex: exIdx + 1,
        holdNumber: 1,
        side: nextEx.hasSides ? 'left' : 'both',
        durationSeconds: EXERCISE_TRANSITION_SECONDS,
        isExerciseChange: true,
      });
    }
  });

  return steps;
}

const BACK_ROUTINE_STEPS = buildBackRoutineSteps();

function getFirstHoldStepIndex(exerciseIndex: number): number {
  const idx = BACK_ROUTINE_STEPS.findIndex(
    (step) => step.kind === 'hold' && step.exerciseIndex === exerciseIndex
  );
  return idx >= 0 ? idx : 0;
}

function getSideLabel(side: Side): string {
  if (side === 'left') return 'Lijeva strana';
  if (side === 'right') return 'Desna strana';
  return 'Obje strane';
}

export function BackRoutinePlayerView({
  onCompleteRoutine,
  onExit,
}: BackRoutinePlayerViewProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [status, setStatus] = useState<PlayerStatus>('ready');
  const [remainingMs, setRemainingMs] = useState(
    BACK_ROUTINE_STEPS[0].durationSeconds * 1000
  );
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const [finishOpen, setFinishOpen] = useState(false);
  const wasRunningBeforeDialogRef = useRef(false);

  const [completed, setCompleted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedDuration, setSavedDuration] = useState(0);

  const endsAtRef = useRef<number | null>(null);
  const pausedRemainingMsRef = useRef<number>(
    BACK_ROUTINE_STEPS[0].durationSeconds * 1000
  );
  const startedAtRef = useRef<number | null>(null);
  const mountTimeRef = useRef<number>(Date.now());
  const completingRef = useRef(false);

  const step = BACK_ROUTINE_STEPS[stepIndex];
  const exercise = BACK_ROUTINE[step.exerciseIndex];
  const totalExercises = BACK_ROUTINE.length;
  const totalSteps = BACK_ROUTINE_STEPS.length;

  const triggerFeedback = useCallback((isFinal = false) => {
    playStretchChime(isFinal);
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(35);
    }
  }, []);

  const finishRoutine = useCallback(async () => {
    if (completingRef.current) return;
    completingRef.current = true;
    endsAtRef.current = null;
    setFinishOpen(false);
    setStatus('paused');

    const baseTime = startedAtRef.current ?? mountTimeRef.current;
    const elapsed = Math.max(1, Math.round((Date.now() - baseTime) / 1000));
    setSavedDuration(elapsed);
    setCompleted(true);
    setSaving(true);
    triggerFeedback(true);

    try {
      await onCompleteRoutine(elapsed);
    } finally {
      setSaving(false);
    }
  }, [onCompleteRoutine, triggerFeedback]);

  const jumpToStep = useCallback(
    (nextIndex: number, keepRunning?: boolean) => {
      const clamped = Math.max(0, Math.min(totalSteps - 1, nextIndex));
      const nextStep = BACK_ROUTINE_STEPS[clamped];
      const ms = nextStep.durationSeconds * 1000;
      const shouldRun = keepRunning ?? status === 'running';

      setStepIndex(clamped);
      setRemainingMs(ms);
      pausedRemainingMsRef.current = ms;

      if (shouldRun) {
        startedAtRef.current ??= Date.now();
        endsAtRef.current = Date.now() + ms;
        setStatus('running');
      } else {
        endsAtRef.current = null;
        if (status === 'ready') {
          setStatus('ready');
        } else {
          setStatus('paused');
        }
      }
    },
    [status, totalSteps]
  );

  // Elapsed workout clock while active
  useEffect(() => {
    if (completed || status === 'ready') return;

    const syncElapsed = () => {
      const baseTime = startedAtRef.current ?? mountTimeRef.current;
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - baseTime) / 1000)));
    };

    syncElapsed();
    const id = window.setInterval(syncElapsed, 1000);
    return () => window.clearInterval(id);
  }, [completed, status]);

  // Countdown loop using absolute endsAt timestamp (survives iOS dimming/backgrounding)
  useEffect(() => {
    if (completed || status !== 'running') return;

    const syncRemaining = () => {
      if (endsAtRef.current === null) return;
      const left = Math.max(0, endsAtRef.current - Date.now());
      setRemainingMs(left);

      if (left <= 0) {
        endsAtRef.current = null;
        if (stepIndex + 1 < totalSteps) {
          const nextStep = BACK_ROUTINE_STEPS[stepIndex + 1];
          const nextMs = nextStep.durationSeconds * 1000;
          triggerFeedback(false);
          setStepIndex(stepIndex + 1);
          pausedRemainingMsRef.current = nextMs;
          setRemainingMs(nextMs);
          endsAtRef.current = Date.now() + nextMs;
        } else {
          void finishRoutine();
        }
      }
    };

    syncRemaining();
    const intervalId = window.setInterval(syncRemaining, 100);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') syncRemaining();
    };
    const handleFocus = () => syncRemaining();

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
    };
  }, [completed, status, stepIndex, totalSteps, triggerFeedback, finishRoutine]);

  function handlePrimaryToggle() {
    blurActiveElement();
    if (status === 'ready') {
      unlockStretchAudio();
      startedAtRef.current ??= Date.now();
      endsAtRef.current = Date.now() + remainingMs;
      setStatus('running');
      return;
    }

    if (status === 'running') {
      const left =
        endsAtRef.current !== null
          ? Math.max(0, endsAtRef.current - Date.now())
          : remainingMs;
      pausedRemainingMsRef.current = left;
      endsAtRef.current = null;
      setRemainingMs(left);
      setStatus('paused');
      return;
    }

    // Resume from paused
    unlockStretchAudio();
    startedAtRef.current ??= Date.now();
    endsAtRef.current = Date.now() + pausedRemainingMsRef.current;
    setStatus('running');
  }

  function handlePreviousExercise() {
    blurActiveElement();
    if (stepIndex === 0) return;

    const currentExStart = getFirstHoldStepIndex(step.exerciseIndex);
    if (stepIndex > currentExStart) {
      jumpToStep(currentExStart);
      return;
    }

    if (step.exerciseIndex > 0) {
      jumpToStep(getFirstHoldStepIndex(step.exerciseIndex - 1));
    } else {
      jumpToStep(0);
    }
  }

  function handleSkip() {
    blurActiveElement();
    if (step.kind === 'rest') {
      if (stepIndex + 1 < totalSteps) {
        triggerFeedback(false);
        jumpToStep(stepIndex + 1, status === 'running');
      } else {
        void finishRoutine();
      }
      return;
    }

    // On active hold: jump to first hold of next exercise, or finish if last exercise
    if (step.exerciseIndex + 1 < totalExercises) {
      jumpToStep(getFirstHoldStepIndex(step.exerciseIndex + 1), status === 'running');
    } else {
      void finishRoutine();
    }
  }

  function openFinishSheet() {
    blurActiveElement();
    if (status === 'running') {
      wasRunningBeforeDialogRef.current = true;
      const left =
        endsAtRef.current !== null
          ? Math.max(0, endsAtRef.current - Date.now())
          : remainingMs;
      pausedRemainingMsRef.current = left;
      endsAtRef.current = null;
      setRemainingMs(left);
      setStatus('paused');
    } else {
      wasRunningBeforeDialogRef.current = false;
    }
    setFinishOpen(true);
  }

  function handleFinishOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      blurActiveElement();
      setFinishOpen(false);
      if (wasRunningBeforeDialogRef.current && !completed) {
        wasRunningBeforeDialogRef.current = false;
        endsAtRef.current = Date.now() + pausedRemainingMsRef.current;
        setStatus('running');
      }
    } else {
      setFinishOpen(true);
    }
  }

  const displaySeconds = Math.ceil(remainingMs / 1000);
  const progressRatio =
    step.durationSeconds > 0
      ? Math.max(0, Math.min(1, remainingMs / (step.durationSeconds * 1000)))
      : 0;
  const strokeDashoffset = CIRCLE_CIRCUMFERENCE * (1 - progressRatio);

  const routineProgressPct = completed
    ? 100
    : Math.max(
        Math.round(((step.exerciseIndex + 1) / totalExercises) * 100),
        Math.round(((stepIndex + 1) / totalSteps) * 100)
      );

  const isRest = step.kind === 'rest';

  const phaseLabel =
    status === 'ready'
      ? 'SPREMNO'
      : status === 'paused'
        ? 'PAUZIRANO'
        : isRest
          ? 'OPUSTI / PROMIJENI'
          : 'DRŽI';

  const ringStrokeClass = isRest ? 'text-zinc-500' : 'text-emerald-400';

  return (
    <div className="flex min-h-dvh flex-col bg-black">
      {/* Minimal Fixed Safe-Area Header (NO finish button here) */}
      <header
        className="fixed top-0 left-1/2 z-40 w-full max-w-md -translate-x-1/2 border-b border-white/[0.08] bg-black/85 px-5 pb-3 backdrop-blur-2xl"
        style={{ paddingTop: 'calc(env(safe-area-inset-top) + 12px)' }}
      >
        <div className="mb-2.5 h-1 w-full overflow-hidden rounded-full bg-white/[0.07]">
          <div
            className="h-full rounded-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${routineProgressPct}%` }}
          />
        </div>

        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-500/10">
            <Shield className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
              Stabilizacija leđa
            </p>
            <p className="text-sm font-bold tabular-nums text-zinc-100">
              {completed ? 'Završeno' : `Vježba ${step.exerciseIndex + 1} / ${totalExercises}`}
            </p>
          </div>
        </div>
      </header>

      {/* Main Stage */}
      <main
        className="flex flex-1 flex-col items-center justify-center px-5"
        style={{
          paddingTop: 'calc(env(safe-area-inset-top) + 86px)',
          paddingBottom: 'calc(env(safe-area-inset-bottom) + 132px)',
        }}
      >
        {completed ? (
          <div className="flex w-full max-w-sm flex-col items-center space-y-6 text-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-full border border-emerald-500/35 bg-emerald-500/15 shadow-lg shadow-emerald-500/10">
              <CheckCircle2 className="h-10 w-10 text-emerald-400" />
            </div>

            <div className="space-y-2">
              <h2 className="text-2xl font-extrabold tracking-tight text-white">
                Rutina za leđa odrađena ✓
              </h2>
              <p className="text-sm text-zinc-400">
                Stabilizatori trupa i donjih leđa su aktivirani.
              </p>
              <p className="text-xs font-medium tabular-nums text-emerald-400">
                Trajanje: {formatDuration(savedDuration)} ·{' '}
                {saving ? 'Spremanje...' : 'Spremljeno u povijest'}
              </p>
            </div>

            <Button
              size="lg"
              className="w-full"
              disabled={saving}
              onClick={() => {
                blurActiveElement();
                onExit();
              }}
            >
              Povratak na Danas
            </Button>
          </div>
        ) : (
          <div className="flex w-full max-w-sm flex-col items-center space-y-4 text-center">
            {/* Title + Equipment Pill */}
            <div className="space-y-2">
              {isRest && step.isExerciseChange && (
                <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  Sljedeća vježba
                </p>
              )}
              <h2 className="text-2xl font-extrabold leading-tight tracking-tight text-white">
                {exercise.name}
              </h2>
              <div className="flex justify-center">
                <span className="inline-flex items-center rounded-full border border-white/[0.1] bg-white/[0.05] px-3 py-1 text-xs font-medium text-zinc-300">
                  {exercise.equipment}
                </span>
              </div>
            </div>

            {/* Hold Counter & Side Badge */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              <span className="inline-flex items-center rounded-full border border-white/[0.1] bg-[#141417] px-3 py-1 text-xs font-semibold tabular-nums text-zinc-200">
                Zadržaj {step.holdNumber} / {exercise.holds}
              </span>
              {exercise.hasSides && (
                <span
                  className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${
                    isRest
                      ? 'border-zinc-700 bg-zinc-900 text-zinc-200'
                      : 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                  }`}
                >
                  {getSideLabel(step.side)}
                </span>
              )}
            </div>

            {/* Phase Indicator + Focal Countdown Ring */}
            <div className="flex flex-col items-center space-y-2.5 pt-1">
              <span
                className={`inline-flex items-center rounded-full border px-3.5 py-1 text-[11px] font-bold tracking-wider ${
                  isRest
                    ? 'border-white/[0.1] bg-zinc-900/90 text-zinc-300'
                    : status === 'paused'
                      ? 'border-white/[0.12] bg-zinc-900/90 text-zinc-200'
                      : 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                }`}
              >
                {phaseLabel}
              </span>

              <div className="relative flex h-44 w-44 items-center justify-center">
                <svg className="h-full w-full -rotate-90" viewBox="0 0 180 180">
                  <circle
                    cx="90"
                    cy="90"
                    r={CIRCLE_RADIUS}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="8"
                    className="text-zinc-800"
                  />
                  <circle
                    cx="90"
                    cy="90"
                    r={CIRCLE_RADIUS}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={CIRCLE_CIRCUMFERENCE}
                    strokeDashoffset={strokeDashoffset}
                    className={`${ringStrokeClass} transition-[stroke-dashoffset] duration-100 ease-linear`}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-6xl font-extrabold leading-none tabular-nums text-white">
                    {displaySeconds}
                  </span>
                  <span className="mt-1 text-xs font-medium text-zinc-400">
                    sek.
                  </span>
                </div>
              </div>
            </div>

            {/* Concise Two-Line Cue Card */}
            <div className="w-full space-y-2 rounded-3xl border border-white/[0.08] bg-[#141417] p-4 text-left">
              <p className="text-xs leading-snug text-zinc-100">
                <span className="font-semibold text-zinc-400">Položaj: </span>
                {exercise.position}
              </p>
              <p className="text-xs leading-snug text-zinc-100">
                <span className="font-semibold text-emerald-400">Disanje: </span>
                {exercise.breathing}
              </p>
            </div>
          </div>
        )}
      </main>

      {/* Fixed Frosted Bottom Action Dock */}
      {!completed && (
        <div
          className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-md border-t border-white/10 bg-black/85 px-5 pt-3 backdrop-blur-2xl"
          style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}
        >
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon"
              disabled={stepIndex === 0}
              aria-label="Prethodna vježba"
              onClick={handlePreviousExercise}
              className="h-12 w-12 shrink-0"
            >
              <ChevronLeft className="h-5 w-5" />
            </Button>

            <Button
              type="button"
              variant={status === 'running' ? 'secondary' : 'default'}
              onClick={handlePrimaryToggle}
              className="h-12 flex-1 rounded-2xl text-sm font-bold"
            >
              {status === 'ready' ? (
                <>
                  <Play className="h-4 w-4 fill-current" />
                  Kreni
                </>
              ) : status === 'running' ? (
                <>
                  <Pause className="h-4 w-4" />
                  Pauza
                </>
              ) : (
                <>
                  <Play className="h-4 w-4 fill-current" />
                  Nastavi
                </>
              )}
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={handleSkip}
              className="h-12 shrink-0 rounded-2xl px-3.5 text-xs font-semibold"
            >
              Preskoči
              <FastForward className="h-3.5 w-3.5" />
            </Button>
          </div>

          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="text-xs font-medium tabular-nums text-zinc-500">
              {status === 'ready'
                ? `${totalExercises} vježbi · ~10 min`
                : `Proteklo: ${formatDuration(elapsedSeconds)}`}
            </span>
            <button
              type="button"
              onClick={openFinishSheet}
              className="inline-flex min-h-[38px] items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 text-xs font-semibold text-emerald-300 transition-all hover:bg-emerald-500/20 active:scale-[0.97]"
            >
              Završi
            </button>
          </div>
        </div>
      )}

      {/* Non-Autofocusing Finish Confirmation Sheet */}
      <Dialog open={finishOpen} onOpenChange={handleFinishOpenChange}>
        <DialogContent sheet onOpenAutoFocus={(e) => e.preventDefault()}>
          <DialogHeader>
            <DialogTitle>Završiti rutinu?</DialogTitle>
            <DialogDescription>
              Možeš spremiti rutinu u povijest ili izaći bez spremanja.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-4 flex flex-col gap-2">
            <Button
              type="button"
              size="lg"
              className="w-full"
              disabled={saving}
              onClick={() => {
                blurActiveElement();
                void finishRoutine();
              }}
            >
              Spremi i završi
            </Button>
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() => handleFinishOpenChange(false)}
            >
              Nastavi rutinu
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="w-full text-red-400 hover:text-red-300"
              onClick={() => {
                blurActiveElement();
                wasRunningBeforeDialogRef.current = false;
                setFinishOpen(false);
                onExit();
              }}
            >
              Izađi bez spremanja
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
