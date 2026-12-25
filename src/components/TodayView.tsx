'use client';

import { useMemo, useState } from 'react';
import { ArrowRight, Play, RotateCcw, Shield, Wind } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { BACK_ROUTINE } from '@/data/backRoutine';
import { MUSCLE_GROUP_LABELS } from '@/labels';
import { formatShortCroatianDate, getLocalDateKey } from '@/lib/progress';
import { getRecommendedTemplateId } from '@/lib/rotation';
import { blurActiveElement } from '@/lib/utils';
import type {
  ActiveWorkoutDraft,
  BackRoutineLog,
  Exercise,
  MuscleGroup,
  WorkoutLog,
  WorkoutTemplate,
} from '@/types';

interface TodayViewProps {
  templates: WorkoutTemplate[];
  exercises: Exercise[];
  workoutLogs: WorkoutLog[];
  backRoutineLogs: BackRoutineLog[];
  draft: ActiveWorkoutDraft | null;
  onStartWorkout: (template: WorkoutTemplate) => void;
  onResumeDraft: () => void;
  onDiscardDraft: () => void;
  onStartStretch: () => void;
  onStartBackRoutine: () => void;
}

function splitTemplateTitle(name: string): { main: string; sub: string | null } {
  const openIdx = name.indexOf('(');
  if (openIdx === -1) return { main: name.trim(), sub: null };
  const main = name.slice(0, openIdx).trim();
  const sub = name.slice(openIdx + 1).replace(/\)\s*$/, '').trim();
  return { main: main || name.trim(), sub: sub || null };
}

export function TodayView({
  templates,
  exercises,
  workoutLogs,
  backRoutineLogs,
  draft,
  onStartWorkout,
  onResumeDraft,
  onDiscardDraft,
  onStartStretch,
  onStartBackRoutine,
}: TodayViewProps) {
  const [backPreviewOpen, setBackPreviewOpen] = useState(false);

  const recommendedId = getRecommendedTemplateId(workoutLogs, templates);
  const recommendedTemplate =
    templates.find((t) => t.id === recommendedId) ?? templates[0] ?? null;

  const lastLog = workoutLogs[0] ?? null;

  const backRoutineDoneToday = useMemo(() => {
    const todayKey = getLocalDateKey(new Date());
    return backRoutineLogs.some((log) => getLocalDateKey(log.completedAt) === todayKey);
  }, [backRoutineLogs]);

  const exerciseMap = useMemo(
    () => new Map(exercises.map((e) => [e.id, e])),
    [exercises]
  );

  const heroMuscleGroups = useMemo(() => {
    if (!recommendedTemplate) return [];
    const seen = new Set<MuscleGroup>();
    const list: MuscleGroup[] = [];
    for (const item of recommendedTemplate.items) {
      const ex = exerciseMap.get(item.exerciseId);
      if (ex && !seen.has(ex.muscleGroup)) {
        seen.add(ex.muscleGroup);
        list.push(ex.muscleGroup);
      }
    }
    return list;
  }, [recommendedTemplate, exerciseMap]);

  const todayLabel = useMemo(() => {
    const formatted = new Intl.DateTimeFormat('hr-HR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(new Date());
    return formatted.toUpperCase();
  }, []);

  const heroTitle = recommendedTemplate
    ? splitTemplateTitle(recommendedTemplate.name)
    : null;

  return (
    <div className="space-y-4 pb-28">
      {/* Compact Editorial Date Label */}
      <div className="pt-1">
        <p className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-zinc-500">
          {todayLabel}
        </p>
      </div>

      {/* Unfinished Draft Recovery Banner */}
      {draft && (
        <section className="rounded-xl border border-[#D4FF00]/45 bg-[#0C0C0E] p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#D4FF00]">
                Trening u tijeku
              </p>
              <p className="mt-1 truncate font-display text-2xl font-extrabold uppercase tracking-tight text-white">
                {draft.templateName}
              </p>
              <p className="mt-0.5 text-xs text-zinc-400">
                Spremljeno lokalno — nastavi gdje si stao
              </p>
            </div>
            <RotateCcw className="h-4.5 w-4.5 shrink-0 text-[#D4FF00]" />
          </div>
          <div className="mt-3.5 flex gap-2">
            <Button
              onClick={() => {
                blurActiveElement();
                onResumeDraft();
              }}
              className="flex-1 font-display text-base font-extrabold uppercase tracking-wider"
            >
              Nastavi
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                blurActiveElement();
                onDiscardDraft();
              }}
            >
              Odbaci
            </Button>
          </div>
        </section>
      )}

      {/* Hero Next-Workout Swiss Athletic Poster */}
      {recommendedTemplate && heroTitle && (
        <section className="rounded-2xl border border-white/[0.12] bg-[#0C0C0E] p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#D4FF00]">
              Sljedeći trening
            </span>
            {lastLog && (
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] tabular-nums text-zinc-500">
                Zadnji {formatShortCroatianDate(lastLog.completedAt)}
              </span>
            )}
          </div>

          <div className="mt-4">
            <h2
              className={`font-display font-extrabold uppercase tracking-tight text-white ${
                heroTitle.sub ? 'text-6xl leading-[0.94]' : 'text-5xl leading-[0.95]'
              }`}
            >
              {heroTitle.main}
            </h2>
            {heroTitle.sub && (
              <p className="mt-1.5 font-mono text-xs uppercase tracking-[0.14em] text-zinc-400">
                {heroTitle.sub}
              </p>
            )}
          </div>

          <div className="my-4 border-t border-white/[0.12]" />

          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {heroMuscleGroups.map((mg) => (
                <span
                  key={mg}
                  className="rounded-md border border-white/[0.12] bg-black px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-zinc-300"
                >
                  {MUSCLE_GROUP_LABELS[mg]}
                </span>
              ))}
            </div>

            <p className="font-mono text-[11px] uppercase tracking-[0.14em] tabular-nums text-zinc-400">
              {recommendedTemplate.items.length} vježbi • zagrijavanje + trening
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              blurActiveElement();
              onStartWorkout(recommendedTemplate);
            }}
            className="volt-shimmer mt-5 inline-flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-[#D4FF00] px-5 font-display text-xl font-extrabold uppercase tracking-wider text-black transition-transform duration-100 hover:bg-[#e1ff4d] active:scale-[0.97]"
          >
            <span>Kreni s treningom</span>
            <ArrowRight className="h-5 w-5 stroke-[2.5]" />
          </button>
        </section>
      )}

      {/* Compact 2-Column Quick-Access Strip */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => {
            blurActiveElement();
            setBackPreviewOpen(true);
          }}
          className={`flex flex-col justify-between gap-4 rounded-xl border bg-[#0C0C0E] p-4 text-left transition-transform duration-100 active:scale-[0.97] ${
            backRoutineDoneToday
              ? 'border-[#D4FF00]/45'
              : 'border-white/[0.12] hover:border-white/25'
          }`}
        >
          <div className="flex w-full items-center justify-between">
            <Shield className="h-5 w-5 text-white" />
            {backRoutineDoneToday && (
              <span className="rounded bg-[#D4FF00] px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-black">
                ✓
              </span>
            )}
          </div>

          <div className="min-w-0 space-y-1">
            <p className="font-display text-xl font-extrabold uppercase leading-tight tracking-tight text-white">
              Leđa (doma)
            </p>
            <p className="font-mono text-[11px] tabular-nums text-zinc-400">
              7 vježbi • 10 min
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            blurActiveElement();
            onStartStretch();
          }}
          className="flex flex-col justify-between gap-4 rounded-xl border border-white/[0.12] bg-[#0C0C0E] p-4 text-left transition-transform duration-100 hover:border-white/25 active:scale-[0.97]"
        >
          <div className="flex w-full items-center justify-between">
            <Wind className="h-5 w-5 text-white" />
          </div>

          <div className="min-w-0 space-y-1">
            <p className="font-display text-xl font-extrabold uppercase leading-tight tracking-tight text-white">
              Istezanje
            </p>
            <p className="font-mono text-[11px] tabular-nums text-zinc-400">
              5 položaja • 5 min
            </p>
          </div>
        </button>
      </div>

      {/* Back Routine Preview Sheet */}
      <Dialog open={backPreviewOpen} onOpenChange={setBackPreviewOpen}>
        <DialogContent sheet onOpenAutoFocus={(e) => e.preventDefault()}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Shield className="h-4.5 w-4.5 text-[#D4FF00]" />
              Stabilizacija leđa
            </DialogTitle>
            <DialogDescription className="font-mono text-[11px] uppercase tracking-[0.12em] tabular-nums">
              7 izometrijskih vježbi • 10 min
            </DialogDescription>
          </DialogHeader>

          <div className="mt-4 space-y-2">
            {BACK_ROUTINE.map((ex, idx) => (
              <div
                key={ex.id}
                className="flex items-start gap-3 rounded-xl border border-white/[0.12] bg-black px-3.5 py-2.5"
              >
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/[0.12] bg-[#0C0C0E] font-mono text-[11px] font-bold tabular-nums text-[#D4FF00]">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold leading-snug text-white">
                    {ex.name}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] tabular-nums text-zinc-400">
                      {ex.holds} × {ex.holdSeconds} s
                      {ex.hasSides ? ' / str.' : ''}
                    </span>
                    <span className="rounded border border-white/[0.12] bg-[#0C0C0E] px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.1em] text-zinc-300">
                      {ex.equipment}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <Button
            size="lg"
            className="mt-5 w-full"
            onClick={() => {
              blurActiveElement();
              setBackPreviewOpen(false);
              onStartBackRoutine();
            }}
          >
            <Play className="h-4 w-4 fill-current" />
            Kreni (10 min)
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
