'use client';

import { useMemo } from 'react';
import { Flame, Play, RotateCcw, Sparkles, Wind } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { formatCroatianDate, MUSCLE_GROUP_LABELS } from '@/labels';
import { getWeeklyWorkoutCount } from '@/lib/progress';
import { getRecommendedTemplateId } from '@/lib/rotation';
import type {
  ActiveWorkoutDraft,
  Exercise,
  MuscleGroup,
  WorkoutLog,
  WorkoutTemplate,
} from '@/types';

interface TodayViewProps {
  templates: WorkoutTemplate[];
  exercises: Exercise[];
  workoutLogs: WorkoutLog[];
  draft: ActiveWorkoutDraft | null;
  onStartWorkout: (template: WorkoutTemplate) => void;
  onResumeDraft: () => void;
  onDiscardDraft: () => void;
  onStartStretch: () => void;
}

export function TodayView({
  templates,
  exercises,
  workoutLogs,
  draft,
  onStartWorkout,
  onResumeDraft,
  onDiscardDraft,
  onStartStretch,
}: TodayViewProps) {
  const recommendedId = getRecommendedTemplateId(workoutLogs, templates);
  const recommendedTemplate =
    templates.find((t) => t.id === recommendedId) ?? templates[0] ?? null;

  const lastLog = workoutLogs[0] ?? null;
  const weeklyCount = useMemo(
    () => getWeeklyWorkoutCount(workoutLogs),
    [workoutLogs]
  );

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

  return (
    <div className="space-y-4 pb-28">
      {/* Unfinished draft recovery card */}
      {draft && (
        <Card className="border-emerald-500/35 bg-emerald-950/20">
          <CardContent className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                  Trening u tijeku
                </p>
                <p className="mt-1 truncate text-base font-bold tracking-tight text-zinc-50">
                  {draft.templateName}
                </p>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Spremljeno lokalno — nastavi gdje si stao
                </p>
              </div>
              <RotateCcw className="h-5 w-5 shrink-0 text-emerald-400" />
            </div>
            <div className="mt-3.5 flex gap-2">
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
            className="pointer-events-none absolute -inset-1 rounded-[28px] bg-emerald-500/10 blur-2xl"
          />
          <Card className="relative overflow-hidden border-emerald-500/25 bg-gradient-to-br from-emerald-950/40 via-zinc-900/75 to-zinc-950/90 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-3 py-1 text-[11px] font-semibold text-emerald-300">
                <Sparkles className="h-3 w-3" />
                Sljedeći trening
              </span>

              <span className="inline-flex items-center gap-1 rounded-full border border-white/[0.08] bg-white/[0.05] px-2.5 py-1 text-[11px] font-medium text-zinc-300">
                <Flame className="h-3 w-3 text-emerald-400" />
                Zagrijavanje + Trening
              </span>
            </div>

            <div className="mt-5 space-y-2.5">
              <h2 className="text-2xl font-bold leading-tight tracking-tight text-zinc-50">
                {recommendedTemplate.name}
              </h2>

              <div className="flex flex-wrap items-center gap-1.5">
                {heroMuscleGroups.map((mg) => (
                  <span
                    key={mg}
                    className="rounded-full border border-white/[0.08] bg-white/[0.05] px-2.5 py-0.5 text-[11px] font-medium text-zinc-200"
                  >
                    {MUSCLE_GROUP_LABELS[mg]}
                  </span>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-zinc-400">
                <span className="tabular-nums font-medium text-zinc-300">
                  {recommendedTemplate.items.length} vježbi
                </span>
                {lastLog && (
                  <>
                    <span className="text-zinc-600">•</span>
                    <span className="tabular-nums">
                      Zadnji: {formatCroatianDate(lastLog.completedAt)}
                    </span>
                  </>
                )}
              </div>
            </div>

            <Button
              size="lg"
              className="mt-6 w-full"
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
        <CardContent className="flex items-center justify-between gap-3 p-4">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Tjedni ritam
            </p>
            <p className="mt-0.5 text-base font-bold tabular-nums tracking-tight text-zinc-50">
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

      {/* Secondary Guided Stretching Card */}
      <Card>
        <CardContent className="flex items-center justify-between gap-3 p-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-emerald-500/25 bg-emerald-500/10">
              <Wind className="h-5 w-5 text-emerald-400" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold tracking-tight text-zinc-100">
                Kratko istezanje (~5 min)
              </p>
              <p className="mt-0.5 text-xs text-zinc-400">
                Kukovi, stražnja loža i donja leđa
              </p>
            </div>
          </div>
          <Button
            size="sm"
            variant="secondary"
            className="shrink-0"
            onClick={onStartStretch}
          >
            Pokreni
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
