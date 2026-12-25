'use client';

import { useMemo, useState } from 'react';
import { Flame, Play, RotateCcw, Shield, Sparkles, Wind } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { BACK_ROUTINE } from '@/data/backRoutine';
import { formatCroatianDate, MUSCLE_GROUP_LABELS } from '@/labels';
import { getLocalDateKey, getWeeklyWorkoutCount } from '@/lib/progress';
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
  const weeklyCount = useMemo(
    () => getWeeklyWorkoutCount(workoutLogs),
    [workoutLogs]
  );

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
    return formatted.charAt(0).toUpperCase() + formatted.slice(1);
  }, []);

  return (
    <div className="space-y-5 pb-32">
      {/* iOS 18 Page Header */}
      <div className="space-y-1">
        <h2 className="text-3xl font-extrabold tracking-tight text-white">
          Danas
        </h2>
        <p className="text-sm text-zinc-400">{todayLabel}</p>
      </div>

      {/* Unfinished draft recovery card */}
      {draft && (
        <Card className="border-emerald-500/35 bg-emerald-950/25">
          <CardContent className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                  Trening u tijeku
                </p>
                <p className="mt-1 truncate text-lg font-bold tracking-tight text-white">
                  {draft.templateName}
                </p>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Spremljeno lokalno — nastavi gdje si stao
                </p>
              </div>
              <RotateCcw className="h-5 w-5 shrink-0 text-emerald-400" />
            </div>
            <div className="mt-4 flex gap-2">
              <Button onClick={onResumeDraft} className="flex-1">
                Nastavi trening
              </Button>
              <Button variant="outline" onClick={onDiscardDraft}>
                Odbaci
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Single Flagship Hero Card for Next Scheduled PPL Workout */}
      {recommendedTemplate && (
        <div className="relative">
          {/* Subtle ambient emerald glow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-1 rounded-[32px] bg-emerald-500/10 blur-2xl"
          />
          <Card className="relative overflow-hidden rounded-[28px] border-emerald-500/25 bg-gradient-to-br from-emerald-950/70 via-[#121614] to-[#111114] p-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-3 py-1 text-[11px] font-semibold text-emerald-300">
                <Sparkles className="h-3 w-3" />
                Sljedeći trening
              </span>

              <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-1 text-[11px] font-medium text-zinc-300">
                <Flame className="h-3 w-3 text-emerald-400" />
                Zagrijavanje + Trening
              </span>
            </div>

            <div className="mt-5 space-y-3">
              <h3 className="text-3xl font-extrabold leading-tight tracking-tight text-white">
                {recommendedTemplate.name}
              </h3>

              <div className="flex flex-wrap items-center gap-2">
                {heroMuscleGroups.map((mg) => (
                  <span
                    key={mg}
                    className="rounded-full border border-white/10 bg-white/[0.06] px-3 py-1 text-xs font-semibold text-zinc-200"
                  >
                    {MUSCLE_GROUP_LABELS[mg]}
                  </span>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-zinc-400">
                <span className="font-semibold tabular-nums text-zinc-300">
                  {recommendedTemplate.items.length} vježbi
                </span>
                {lastLog && (
                  <>
                    <span className="text-zinc-600">•</span>
                    <span className="tabular-nums text-zinc-500">
                      Zadnji: {formatCroatianDate(lastLog.completedAt)}
                    </span>
                  </>
                )}
              </div>
            </div>

            <Button
              size="lg"
              className="mt-6 h-14 w-full rounded-2xl bg-emerald-500 text-base font-bold text-black shadow-lg shadow-emerald-500/20"
              onClick={() => onStartWorkout(recommendedTemplate)}
            >
              <Play className="h-4 w-4 fill-current" />
              Kreni s treningom
            </Button>
          </Card>
        </div>
      )}

      {/* Compact Weekly Rhythm Card */}
      <Card>
        <CardContent className="flex items-center justify-between gap-3 p-5">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Tjedni ritam
            </p>
            <p className="mt-1 text-lg font-bold tabular-nums tracking-tight text-white">
              Ovaj tjedan: {weeklyCount} / 4
            </p>
          </div>
          <div className="flex items-center gap-1.5" aria-hidden="true">
            {[0, 1, 2, 3].map((idx) => (
              <span
                key={idx}
                className={`h-2.5 w-7 rounded-full transition-colors ${
                  idx < weeklyCount
                    ? 'bg-emerald-500 shadow-xs shadow-emerald-500/40'
                    : 'bg-white/[0.08]'
                }`}
              />
            ))}
          </div>
        </CardContent>
      </Card>

      {/* 2-Column Quick-Access Grid: Back Routine + Stretching */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => {
            blurActiveElement();
            setBackPreviewOpen(true);
          }}
          className={`flex flex-col justify-between gap-3 rounded-[28px] border bg-[#141417] p-4 text-left shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] transition-all active:scale-[0.97] ${
            backRoutineDoneToday
              ? 'border-emerald-500/35 bg-emerald-950/20'
              : 'border-white/[0.09] hover:border-white/[0.15]'
          }`}
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-emerald-500/25 bg-emerald-500/10">
            <Shield className="h-5 w-5 text-emerald-400" />
          </div>

          <div className="min-w-0 space-y-1">
            <p className="text-sm font-bold tracking-tight text-white">
              Leđa (doma)
            </p>
            <p className="text-xs tabular-nums text-zinc-400">
              7 vježbi • ~10 min
            </p>
            {backRoutineDoneToday && (
              <span className="mt-1 inline-flex items-center rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                Odrađeno danas ✓
              </span>
            )}
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            blurActiveElement();
            onStartStretch();
          }}
          className="flex flex-col justify-between gap-3 rounded-[28px] border border-white/[0.09] bg-[#141417] p-4 text-left shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] transition-all hover:border-white/[0.15] active:scale-[0.97]"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-emerald-500/25 bg-emerald-500/10">
            <Wind className="h-5 w-5 text-emerald-400" />
          </div>

          <div className="min-w-0 space-y-1">
            <p className="text-sm font-bold tracking-tight text-white">
              Istezanje
            </p>
            <p className="text-xs tabular-nums text-zinc-400">
              5 položaja • ~5 min
            </p>
          </div>
        </button>
      </div>

      {/* Back Routine Preview Sheet */}
      <Dialog open={backPreviewOpen} onOpenChange={setBackPreviewOpen}>
        <DialogContent sheet onOpenAutoFocus={(e) => e.preventDefault()}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Shield className="h-4.5 w-4.5 text-emerald-400" />
              Stabilizacija leđa
            </DialogTitle>
            <DialogDescription className="tabular-nums">
              7 izometrijskih vježbi • ~10 min
            </DialogDescription>
          </DialogHeader>

          <div className="mt-4 space-y-2">
            {BACK_ROUTINE.map((ex, idx) => (
              <div
                key={ex.id}
                className="flex items-start gap-3 rounded-2xl border border-white/[0.07] bg-[#0c0c0f] px-3.5 py-2.5"
              >
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.04] text-xs font-bold tabular-nums text-zinc-300">
                  {idx + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold leading-snug text-zinc-100">
                    {ex.name}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-medium tabular-nums text-zinc-400">
                      {ex.holds} × {ex.holdSeconds} s
                      {ex.hasSides ? ' / str.' : ''}
                    </span>
                    <span className="rounded-full border border-white/[0.08] bg-white/[0.05] px-2 py-0.5 text-[10px] font-medium text-zinc-300">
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
