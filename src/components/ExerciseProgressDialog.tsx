'use client';

import { TrendingUp } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  EQUIPMENT_LABELS,
  MUSCLE_GROUP_LABELS,
  TRACKING_UNIT_LABELS,
} from '@/labels';
import { getExerciseProgressSessions } from '@/lib/progress';
import type { Exercise, WorkoutLog } from '@/types';

interface ExerciseProgressDialogProps {
  exercise: Exercise | null;
  workoutLogs: WorkoutLog[];
  onClose: () => void;
}

function formatAxisValue(exercise: Exercise, value: number): string {
  const rounded = Number.isInteger(value) ? String(value) : value.toFixed(1);
  if (exercise.equipmentType === 'machine') {
    return `Ozn. ${rounded}`;
  }
  if (exercise.equipmentType === 'bodyweight') {
    return `${rounded} ${TRACKING_UNIT_LABELS[exercise.trackingMode]}`;
  }
  return `${rounded} kg`;
}

export function ExerciseProgressDialog({
  exercise,
  workoutLogs,
  onClose,
}: ExerciseProgressDialogProps) {
  const sessions = exercise ? getExerciseProgressSessions(exercise, workoutLogs, 10) : [];

  const width = 320;
  const height = 148;
  const padLeft = 48;
  const padRight = 14;
  const padTop = 14;
  const padBottom = 24;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  let minVal = 0;
  let maxVal = 1;
  if (sessions.length > 0) {
    const vals = sessions.map((s) => s.metricValue);
    minVal = Math.min(...vals);
    maxVal = Math.max(...vals);
    if (minVal === maxVal) {
      minVal = Math.max(0, minVal - 1);
      maxVal = maxVal + 1;
    } else {
      const span = maxVal - minVal;
      minVal = Math.max(0, minVal - span * 0.12);
      maxVal = maxVal + span * 0.12;
    }
  }

  const coords = sessions.map((s, idx) => {
    const x =
      sessions.length === 1
        ? padLeft + plotW / 2
        : padLeft + (idx / (sessions.length - 1)) * plotW;
    const ratio = (s.metricValue - minVal) / (maxVal - minVal);
    const y = padTop + plotH - ratio * plotH;
    return { x, y, session: s };
  });

  const linePath = coords
    .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');

  const areaPath =
    coords.length > 1
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
      : '';

  const midVal = (minVal + maxVal) / 2;

  return (
    <Dialog
      open={Boolean(exercise)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent sheet onOpenAutoFocus={(e) => e.preventDefault()}>
        {exercise && (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-emerald-400" />
                <span>Napredak vježbe</span>
              </DialogTitle>
              <DialogDescription className="text-zinc-300">
                {exercise.name} · {MUSCLE_GROUP_LABELS[exercise.muscleGroup]} ·{' '}
                {EQUIPMENT_LABELS[exercise.equipmentType]}
              </DialogDescription>
            </DialogHeader>

            <div className="mt-4 space-y-4">
              <div className="rounded-3xl border border-white/[0.08] bg-zinc-950/80 p-3.5">
                <div className="mb-2 flex items-center justify-between text-[11px] text-zinc-400">
                  <span>
                    {exercise.equipmentType === 'barbell'
                      ? 'Maks. radno opterećenje (kg)'
                      : exercise.equipmentType === 'dumbbell'
                        ? 'Maks. opterećenje (kg po ruci)'
                        : exercise.equipmentType === 'machine'
                          ? 'Maks. razina na spravi (Oznaka)'
                          : exercise.trackingMode === 'seconds'
                            ? 'Ukupno trajanje (sek.)'
                            : 'Ukupno ponavljanja (pon.)'}
                  </span>
                  <span className="tabular-nums">Zadnjih {sessions.length}</span>
                </div>

                {sessions.length === 0 ? (
                  <div className="flex h-28 items-center justify-center text-xs text-zinc-500">
                    Još nema zabilježenih serija za ovu vježbu.
                  </div>
                ) : (
                  <svg
                    viewBox={`0 0 ${width} ${height}`}
                    role="img"
                    aria-label={`Graf napretka za vježbu ${exercise.name}`}
                    className="h-auto w-full"
                  >
                    <defs>
                      <linearGradient id="gym-progress-fill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#10b981" stopOpacity="0.28" />
                        <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
                      </linearGradient>
                    </defs>

                    {[
                      { val: maxVal, y: padTop },
                      { val: midVal, y: padTop + plotH / 2 },
                      { val: minVal, y: padTop + plotH },
                    ].map((tick, i) => (
                      <g key={i}>
                        <line
                          x1={padLeft}
                          y1={tick.y}
                          x2={width - padRight}
                          y2={tick.y}
                          stroke="rgba(255,255,255,0.08)"
                          strokeDasharray="3 3"
                          strokeWidth="1"
                        />
                        <text
                          x={padLeft - 6}
                          y={tick.y + 3}
                          textAnchor="end"
                          fill="#a1a1aa"
                          fontSize="9"
                        >
                          {formatAxisValue(exercise, tick.val)}
                        </text>
                      </g>
                    ))}

                    {areaPath && (
                      <path d={areaPath} fill="url(#gym-progress-fill)" />
                    )}
                    {coords.length > 1 && (
                      <path
                        d={linePath}
                        fill="none"
                        stroke="#10b981"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}

                    {coords.map(({ x, y, session }) => (
                      <circle
                        key={session.workoutLogId}
                        cx={x}
                        cy={y}
                        r={4}
                        fill="#10b981"
                        stroke="#000000"
                        strokeWidth="2"
                      />
                    ))}

                    {coords.map(({ x, session }, idx) => {
                      const showLabel =
                        coords.length <= 4 ||
                        idx === 0 ||
                        idx === coords.length - 1 ||
                        idx === Math.floor((coords.length - 1) / 2);
                      if (!showLabel) return null;
                      return (
                        <text
                          key={`x-${session.workoutLogId}`}
                          x={x}
                          y={height - 6}
                          textAnchor="middle"
                          fill="#71717a"
                          fontSize="9"
                        >
                          {session.shortDate}
                        </text>
                      );
                    })}
                  </svg>
                )}
              </div>

              {sessions.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    Nedavni treninzi
                  </p>
                  <div className="space-y-1.5">
                    {[...sessions].reverse().map((s) => (
                      <div
                        key={s.workoutLogId}
                        className="rounded-2xl border border-white/[0.06] bg-zinc-950/60 px-3.5 py-2.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2 tabular-nums">
                          <span className="text-zinc-400">{s.fullDate}</span>
                          <span className="font-semibold text-zinc-100">
                            {s.metricLabel}
                          </span>
                        </div>
                        <p className="mt-1 tabular-nums text-zinc-300">
                          {s.setsSummary}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
