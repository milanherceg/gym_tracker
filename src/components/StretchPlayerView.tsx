'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  FastForward,
  Pause,
  Play,
  SkipForward,
  Wind,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { STRETCH_ROUTINE } from '@/data/stretches';
import { formatDuration } from '@/labels';
import { playStretchChime } from '@/lib/stretch-audio';

interface StretchPlayerViewProps {
  onCompleteRoutine: (durationSeconds: number) => Promise<void>;
  onExit: () => void;
}

type StretchSide = 'left' | 'right' | 'both';
type TransitionKind = 'side' | 'next';

const TRANSITION_SECONDS = 5;
const CIRCLE_RADIUS = 76;
const CIRCLE_CIRCUMFERENCE = 2 * Math.PI * CIRCLE_RADIUS;

function getInitialSide(index: number): StretchSide {
  return STRETCH_ROUTINE[index]?.hasSides ? 'left' : 'both';
}

function getSideLabel(side: StretchSide): string {
  if (side === 'left') return 'Lijeva strana';
  if (side === 'right') return 'Desna strana';
  return 'Obje strane / Opuštanje';
}

export function StretchPlayerView({
  onCompleteRoutine,
  onExit,
}: StretchPlayerViewProps) {
  const [stretchIndex, setStretchIndex] = useState(0);
  const [side, setSide] = useState<StretchSide>(() => getInitialSide(0));
  const [isPaused, setIsPaused] = useState(false);

  const [transition, setTransition] = useState<{
    kind: TransitionKind;
    nextIndex: number;
    nextSide: StretchSide;
  } | null>(null);

  const [completed, setCompleted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedDuration, setSavedDuration] = useState(0);

  const startedAtRef = useRef<number>(Date.now());
  const endsAtRef = useRef<number | null>(null);
  const pausedRemainingMsRef = useRef<number>(0);

  const currentStretch = STRETCH_ROUTINE[stretchIndex];
  const totalStretches = STRETCH_ROUTINE.length;

  const activeTotalSeconds = transition
    ? TRANSITION_SECONDS
    : currentStretch.mode === 'timed'
      ? (currentStretch.durationSeconds ?? 35)
      : 0;

  const [remainingMs, setRemainingMs] = useState<number>(
    activeTotalSeconds * 1000
  );

  const triggerFeedback = useCallback((isFinal = false) => {
    playStretchChime(isFinal);
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(40);
    }
  }, []);

  const finishRoutine = useCallback(async () => {
    if (completed || saving) return;
    endsAtRef.current = null;
    const elapsed = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
    setSavedDuration(elapsed);
    setCompleted(true);
    setSaving(true);
    triggerFeedback(true);
    try {
      await onCompleteRoutine(elapsed);
    } finally {
      setSaving(false);
    }
  }, [completed, saving, onCompleteRoutine, triggerFeedback]);

  const startTransition = useCallback(
    (kind: TransitionKind, nextIndex: number, nextSide: StretchSide) => {
      setIsPaused(false);
      setTransition({ kind, nextIndex, nextSide });
      const ms = TRANSITION_SECONDS * 1000;
      endsAtRef.current = Date.now() + ms;
      setRemainingMs(ms);
    },
    []
  );

  const applyStepImmediate = useCallback((nextIndex: number, nextSide: StretchSide) => {
    setTransition(null);
    setIsPaused(false);
    setStretchIndex(nextIndex);
    setSide(nextSide);

    const nextItem = STRETCH_ROUTINE[nextIndex];
    if (nextItem.mode === 'timed') {
      const ms = (nextItem.durationSeconds ?? 35) * 1000;
      endsAtRef.current = Date.now() + ms;
      setRemainingMs(ms);
    } else {
      endsAtRef.current = null;
      setRemainingMs(0);
    }
  }, []);

  const advanceAfterActiveStep = useCallback(
    (withFeedback: boolean) => {
      if (withFeedback) {
        triggerFeedback(false);
      }

      if (currentStretch.hasSides && side === 'left') {
        startTransition('side', stretchIndex, 'right');
        return;
      }

      const nextIdx = stretchIndex + 1;
      if (nextIdx >= totalStretches) {
        void finishRoutine();
        return;
      }

      startTransition('next', nextIdx, getInitialSide(nextIdx));
    },
    [currentStretch.hasSides, side, stretchIndex, totalStretches, triggerFeedback, startTransition, finishRoutine]
  );

  useEffect(() => {
    if (currentStretch.mode === 'timed') {
      const ms = (currentStretch.durationSeconds ?? 35) * 1000;
      endsAtRef.current = Date.now() + ms;
      setRemainingMs(ms);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (completed) return;
    const isTimedActive = Boolean(transition) || currentStretch.mode === 'timed';
    if (!isTimedActive || isPaused) return;

    const syncRemaining = () => {
      if (endsAtRef.current === null) return;
      const left = Math.max(0, endsAtRef.current - Date.now());
      setRemainingMs(left);

      if (left <= 0) {
        endsAtRef.current = null;
        if (transition) {
          applyStepImmediate(transition.nextIndex, transition.nextSide);
        } else {
          advanceAfterActiveStep(true);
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
  }, [
    completed,
    transition,
    currentStretch.mode,
    isPaused,
    applyStepImmediate,
    advanceAfterActiveStep,
  ]);

  function togglePause() {
    if (transition || currentStretch.mode !== 'timed') return;
    if (isPaused) {
      endsAtRef.current = Date.now() + pausedRemainingMsRef.current;
      setIsPaused(false);
    } else {
      const left =
        endsAtRef.current !== null
          ? Math.max(0, endsAtRef.current - Date.now())
          : remainingMs;
      pausedRemainingMsRef.current = left;
      endsAtRef.current = null;
      setRemainingMs(left);
      setIsPaused(true);
    }
  }

  function handlePrevious() {
    if (transition) {
      applyStepImmediate(stretchIndex, side);
      return;
    }
    if (currentStretch.hasSides && side === 'right') {
      applyStepImmediate(stretchIndex, 'left');
      return;
    }
    if (stretchIndex > 0) {
      const prevIdx = stretchIndex - 1;
      const prevItem = STRETCH_ROUTINE[prevIdx];
      applyStepImmediate(prevIdx, prevItem.hasSides ? 'right' : 'both');
    }
  }

  function handleSkip() {
    if (transition) {
      applyStepImmediate(transition.nextIndex, transition.nextSide);
      return;
    }
    if (currentStretch.hasSides && side === 'left') {
      applyStepImmediate(stretchIndex, 'right');
      return;
    }
    const nextIdx = stretchIndex + 1;
    if (nextIdx >= totalStretches) {
      void finishRoutine();
      return;
    }
    applyStepImmediate(nextIdx, getInitialSide(nextIdx));
  }

  const displaySeconds = Math.ceil(remainingMs / 1000);
  const progressRatio =
    activeTotalSeconds > 0
      ? Math.max(0, Math.min(1, remainingMs / (activeTotalSeconds * 1000)))
      : 0;
  const strokeDashoffset = CIRCLE_CIRCUMFERENCE * (1 - progressRatio);
  const routineProgressPct = completed
    ? 100
    : Math.round(((stretchIndex + 1) / totalStretches) * 100);

  const isFirstStep = !transition && stretchIndex === 0 && side !== 'right';

  return (
    <div className="flex min-h-dvh flex-col bg-black">
      {/* Minimal Fixed Safe-Area Header (NO finish button here) */}
      <header
        className="fixed top-0 left-1/2 z-40 w-full max-w-md -translate-x-1/2 border-b border-white/[0.08] bg-black/85 px-5 pb-3 backdrop-blur-2xl"
        style={{ paddingTop: 'calc(env(safe-area-inset-top) + 10px)' }}
      >
        <div className="mb-2.5 h-1 w-full overflow-hidden rounded-full bg-white/[0.07]">
          <div
            className="h-full rounded-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${routineProgressPct}%` }}
          />
        </div>

        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-500/10">
              <Wind className="h-4 w-4 text-emerald-400" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                Kratko istezanje
              </p>
              <p className="text-sm font-bold tabular-nums text-zinc-100">
                {completed ? 'Završeno' : `Položaj ${stretchIndex + 1} / ${totalStretches}`}
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* Main Centered Display */}
      <main
        className="flex flex-1 flex-col justify-between px-5"
        style={{
          paddingTop: 'calc(env(safe-area-inset-top) + 92px)',
          paddingBottom: 'calc(env(safe-area-inset-bottom) + 16px)',
        }}
      >
        {completed ? (
          <div className="my-auto flex flex-col items-center space-y-6 text-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-full border border-emerald-500/35 bg-emerald-500/15">
              <CheckCircle2 className="h-10 w-10 text-emerald-400" />
            </div>

            <div className="space-y-2">
              <h2 className="text-2xl font-bold tracking-tight text-zinc-50">
                Istezanje završeno ✓
              </h2>
              <p className="text-sm text-zinc-400">
                Kukovi, stražnja loža i donja leđa su rasterećeni.
              </p>
              <p className="text-xs font-medium tabular-nums text-emerald-400">
                Trajanje: {formatDuration(savedDuration)} ·{' '}
                {saving ? 'Spremanje...' : 'Spremljeno u povijest'}
              </p>
            </div>

            <Button
              size="lg"
              className="w-full max-w-xs"
              disabled={saving}
              onClick={onExit}
            >
              Povratak na Danas
            </Button>
          </div>
        ) : transition ? (
          <div className="my-auto flex flex-col items-center space-y-6 text-center">
            <span className="inline-flex items-center rounded-full border border-emerald-500/30 bg-emerald-500/15 px-3.5 py-1 text-xs font-semibold text-emerald-300">
              Priprema
            </span>

            <div className="space-y-2">
              <h2 className="text-2xl font-bold tracking-tight tabular-nums text-zinc-50">
                {transition.kind === 'side'
                  ? `Promijeni stranu — ${displaySeconds} s`
                  : `Sljedeći položaj — ${displaySeconds} s`}
              </h2>
              <p className="text-sm text-zinc-400">
                {transition.kind === 'side'
                  ? `Pripremi se za: ${getSideLabel(transition.nextSide)}`
                  : `Sljedeće: ${STRETCH_ROUTINE[transition.nextIndex].name}`}
              </p>
            </div>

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
                  className="text-emerald-400 transition-[stroke-dashoffset] duration-100 ease-linear"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-5xl font-bold tabular-nums text-zinc-50">
                  {displaySeconds}
                </span>
                <span className="text-xs font-medium text-zinc-400">sek.</span>
              </div>
            </div>

            <div className="w-full max-w-xs space-y-2">
              <Button
                size="lg"
                variant="secondary"
                className="w-full"
                onClick={() =>
                  applyStepImmediate(transition.nextIndex, transition.nextSide)
                }
              >
                <FastForward className="h-4 w-4" />
                Preskoči pauzu
              </Button>
              <Button
                variant="ghost"
                className="w-full text-zinc-400 hover:text-zinc-200"
                onClick={onExit}
              >
                Završi
              </Button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-col items-center space-y-5 pt-2 text-center">
              <span className="inline-flex items-center rounded-full border border-emerald-500/30 bg-emerald-500/15 px-4 py-1.5 text-sm font-semibold text-emerald-300">
                {getSideLabel(side)}
              </span>

              <h2 className="max-w-sm text-2xl font-bold leading-snug tracking-tight text-zinc-50">
                {currentStretch.name}
              </h2>

              {currentStretch.mode === 'timed' ? (
                <div className="relative flex h-44 w-44 items-center justify-center py-2">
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
                      className="text-emerald-400 transition-[stroke-dashoffset] duration-100 ease-linear"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-5xl font-bold tabular-nums text-zinc-50">
                      {displaySeconds}
                    </span>
                    <span className="text-xs font-medium text-zinc-400">
                      {isPaused ? 'Pauzirano' : 'sekundi'}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="w-full max-w-sm rounded-3xl border border-emerald-500/30 bg-emerald-500/10 px-5 py-6">
                  <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                    Kontrolirani pokret
                  </p>
                  <p className="mt-1.5 text-2xl font-bold tabular-nums text-zinc-50">
                    {currentStretch.targetReps ?? 8} sporih ponavljanja
                  </p>
                </div>
              )}

              {/* Concise Two-Line Cue Card: Položaj + Disanje */}
              <div className="w-full max-w-sm space-y-3 rounded-[28px] border border-white/[0.09] bg-[#141417] p-5 text-left shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    Položaj
                  </p>
                  <p className="mt-0.5 text-sm font-medium leading-snug text-zinc-100">
                    {currentStretch.postureCue}
                  </p>
                </div>
                <div className="h-px bg-white/[0.06]" />
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                    Disanje
                  </p>
                  <p className="mt-0.5 text-sm font-medium leading-snug text-zinc-100">
                    {currentStretch.breathingCue}
                  </p>
                </div>
              </div>
            </div>

            {/* Bottom Control Bar (with Završi moved here) */}
            <div className="space-y-2.5 pt-6">
              {currentStretch.mode === 'timed' ? (
                <Button
                  size="lg"
                  className="w-full"
                  variant={isPaused ? 'default' : 'secondary'}
                  onClick={togglePause}
                >
                  {isPaused ? (
                    <>
                      <Play className="h-4 w-4 fill-current" />
                      Nastavi
                    </>
                  ) : (
                    <>
                      <Pause className="h-4 w-4" />
                      Pauza
                    </>
                  )}
                </Button>
              ) : (
                <Button
                  size="lg"
                  className="w-full"
                  onClick={() => advanceAfterActiveStep(true)}
                >
                  {side === 'left' ? 'Gotovo — Desna strana' : 'Sljedeći položaj'}
                </Button>
              )}

              <div className="grid grid-cols-3 gap-2">
                <Button
                  variant="outline"
                  disabled={isFirstStep}
                  onClick={handlePrevious}
                >
                  <ChevronLeft className="h-4 w-4" />
                  Prethodni
                </Button>
                <Button variant="outline" onClick={handleSkip}>
                  Preskoči
                  <SkipForward className="h-4 w-4" />
                </Button>
                <Button
                  variant="outline"
                  onClick={onExit}
                  className="border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                >
                  Završi
                </Button>
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
