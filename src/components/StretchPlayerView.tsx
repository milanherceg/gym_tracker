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
import { blurActiveElement } from '@/lib/utils';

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
  const isFirstStep = !transition && stretchIndex === 0 && side !== 'right';

  return (
    <div className="fixed inset-0 z-20 flex justify-center overflow-hidden bg-black">
      <div className="flex h-full w-full max-w-md flex-col overflow-hidden bg-black">
        {/* Safe-Area Header */}
        <header
          className="shrink-0 border-b border-white/[0.12] bg-black/95 px-4 pb-2.5 backdrop-blur-xl"
          style={{ paddingTop: 'calc(env(safe-area-inset-top) + 8px)' }}
        >
          <div className="mb-2 flex gap-1" aria-hidden="true">
            {STRETCH_ROUTINE.map((item, idx) => {
              const done = completed || idx < stretchIndex;
              const current = !completed && idx === stretchIndex;
              return (
                <span
                  key={item.id}
                  className={`h-1 flex-1 rounded-[1px] transition-colors ${
                    done
                      ? 'bg-[#D4FF00] volt-segment-glow'
                      : current
                        ? 'bg-white'
                        : 'bg-white/[0.12]'
                  }`}
                />
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5">
              <Wind className="h-4.5 w-4.5 text-[#D4FF00]" />
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#D4FF00]">
                Istezanje
              </p>
            </div>
            <p className="font-mono text-xs font-bold tabular-nums tracking-[0.12em] text-white">
              {completed
                ? 'GOTOVO'
                : `${String(stretchIndex + 1).padStart(2, '0')} / ${String(totalStretches).padStart(2, '0')}`}
            </p>
          </div>
        </header>

        {/* Main Centered Display */}
        <main className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">
          <div className="flex min-h-full flex-col items-center justify-center">
            {completed ? (
              <div className="flex flex-col items-center space-y-6 text-center">
                <div className="flex h-20 w-20 items-center justify-center rounded-2xl border border-[#D4FF00]/45 bg-[#D4FF00]/10 volt-segment-glow">
                  <CheckCircle2 className="h-10 w-10 text-[#D4FF00]" />
                </div>

                <div className="space-y-2">
                  <h2 className="font-display text-4xl font-extrabold uppercase tracking-tight text-white">
                    Istezanje završeno ✓
                  </h2>
                  <p className="text-sm text-zinc-400">
                    Kukovi, stražnja loža i donja leđa su rasterećeni.
                  </p>
                  <p className="font-mono text-xs font-bold uppercase tracking-[0.12em] tabular-nums text-[#D4FF00]">
                    Trajanje {formatDuration(savedDuration)} ·{' '}
                    {saving ? 'Spremanje...' : 'Spremljeno'}
                  </p>
                </div>

                <Button
                  size="lg"
                  className="w-full max-w-xs"
                  disabled={saving}
                  onClick={() => {
                    blurActiveElement();
                    onExit();
                  }}
                >
                  Povratak na Danas
                </Button>
              </div>
            ) : transition ? (
              <div className="flex flex-col items-center space-y-6 text-center">
                <span className="inline-flex items-center rounded-md border border-[#D4FF00]/45 bg-[#D4FF00]/12 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#D4FF00]">
                  Priprema
                </span>

                <div className="space-y-2">
                  <h2 className="font-display text-3xl font-extrabold uppercase tracking-tight tabular-nums text-white">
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
                      strokeWidth="6"
                      className="text-white/[0.1]"
                    />
                    <circle
                      cx="90"
                      cy="90"
                      r={CIRCLE_RADIUS}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="6"
                      strokeLinecap="butt"
                      strokeDasharray={CIRCLE_CIRCUMFERENCE}
                      strokeDashoffset={strokeDashoffset}
                      className="text-[#D4FF00] transition-[stroke-dashoffset] duration-100 ease-linear"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="font-mono text-5xl font-bold tabular-nums text-white">
                      {displaySeconds}
                    </span>
                    <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500">
                      sek
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex w-full flex-col items-center space-y-4 text-center">
                <span className="inline-flex items-center rounded-md border border-[#D4FF00]/40 bg-[#D4FF00]/12 px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#D4FF00]">
                  {getSideLabel(side)}
                </span>

                <h2 className="max-w-sm font-display text-3xl font-extrabold uppercase leading-tight tracking-tight text-white">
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
                        strokeWidth="6"
                        className="text-white/[0.1]"
                      />
                      <circle
                        cx="90"
                        cy="90"
                        r={CIRCLE_RADIUS}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="6"
                        strokeLinecap="butt"
                        strokeDasharray={CIRCLE_CIRCUMFERENCE}
                        strokeDashoffset={strokeDashoffset}
                        className="text-[#D4FF00] transition-[stroke-dashoffset] duration-100 ease-linear"
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="font-mono text-6xl font-bold leading-none tabular-nums text-white">
                        {displaySeconds}
                      </span>
                      <span className="mt-1 font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500">
                        {isPaused ? 'Pauzirano' : 'sek'}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="w-full max-w-sm rounded-xl border border-[#D4FF00]/40 bg-[#0C0C0E] px-5 py-6">
                    <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#D4FF00]">
                      Kontrolirani pokret
                    </p>
                    <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-white">
                      {currentStretch.targetReps ?? 8} sporih pon.
                    </p>
                  </div>
                )}

                {/* Concise Two-Line Cue Box: Položaj + Disanje */}
                <div className="w-full max-w-sm space-y-2.5 rounded-xl border border-white/[0.12] bg-[#0C0C0E] p-4 text-left">
                  <div>
                    <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-400">
                      Položaj
                    </p>
                    <p className="mt-0.5 text-sm font-medium leading-snug text-zinc-100">
                      {currentStretch.postureCue}
                    </p>
                  </div>
                  <div className="h-px bg-white/[0.1]" />
                  <div>
                    <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#D4FF00]">
                      Disanje
                    </p>
                    <p className="mt-0.5 text-sm font-medium leading-snug text-zinc-100">
                      {currentStretch.breathingCue}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </main>

        {/* Bottom Control Dock */}
        {!completed && (
          <div
            className="w-full shrink-0 border-t border-white/[0.12] bg-black/95 px-4 pt-2.5 backdrop-blur-xl"
            style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 12px)' }}
          >
            {transition ? (
              <div className="space-y-2">
                <Button
                  size="lg"
                  variant="secondary"
                  className="w-full"
                  onClick={() => {
                    blurActiveElement();
                    applyStepImmediate(transition.nextIndex, transition.nextSide);
                  }}
                >
                  <FastForward className="h-4 w-4" />
                  Preskoči pauzu
                </Button>
                <Button
                  variant="ghost"
                  className="w-full font-mono text-xs uppercase text-zinc-400 hover:text-white"
                  onClick={() => {
                    blurActiveElement();
                    onExit();
                  }}
                >
                  Završi
                </Button>
              </div>
            ) : (
              <div className="space-y-2">
                {currentStretch.mode === 'timed' ? (
                  <Button
                    size="lg"
                    className="w-full"
                    variant={isPaused ? 'default' : 'secondary'}
                    onClick={() => {
                      blurActiveElement();
                      togglePause();
                    }}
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
                    onClick={() => {
                      blurActiveElement();
                      advanceAfterActiveStep(true);
                    }}
                  >
                    {side === 'left' ? 'Gotovo — Desna strana' : 'Sljedeći položaj'}
                  </Button>
                )}

                <div className="grid grid-cols-3 gap-2">
                  <Button
                    variant="outline"
                    disabled={isFirstStep}
                    onClick={() => {
                      blurActiveElement();
                      handlePrevious();
                    }}
                    className="font-mono text-[11px] uppercase"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Natrag
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => {
                      blurActiveElement();
                      handleSkip();
                    }}
                    className="font-mono text-[11px] uppercase"
                  >
                    Preskoči
                    <SkipForward className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => {
                      blurActiveElement();
                      onExit();
                    }}
                    className="border-white/[0.15] font-mono text-[11px] uppercase text-zinc-200 hover:border-[#D4FF00]/50 hover:text-[#D4FF00]"
                  >
                    Završi
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
