'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { getExerciseAnalyticsAction } from '@/app/actions';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  formatExerciseMetaTags,
  TRACKING_UNIT_LABELS,
} from '@/labels';
import {
  buildExerciseAnalyticsFromLogs,
  filterSessionsByTimeframe,
  type AnalyticsMetric,
  type AnalyticsTimeframe,
  type ExerciseAnalyticsData,
  type ExerciseAnalyticsSession,
} from '@/lib/analytics-shared';
import { blurActiveElement } from '@/lib/utils';
import type { Exercise, WorkoutLog } from '@/types';

interface ExerciseAnalyticsSheetProps {
  exercise: Exercise | null;
  workoutLogs: WorkoutLog[];
  onClose: () => void;
  onSelectWorkout?: (workoutId: string) => void;
}

function fmtNum(val: number): string {
  return Number.isInteger(val) ? String(val) : String(Number(val.toFixed(1)));
}

function formatShortDate(iso: string): string {
  return new Intl.DateTimeFormat('hr-HR', {
    day: 'numeric',
    month: 'numeric',
  }).format(new Date(iso));
}

function formatFullDate(iso: string): string {
  return new Intl.DateTimeFormat('hr-HR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(iso));
}

function getMetricValue(session: ExerciseAnalyticsSession, metric: AnalyticsMetric): number {
  if (metric === 'maxLoad') return session.maxLoad;
  if (metric === 'volume') return session.totalVolume;
  if (metric === 'seconds') return session.totalSeconds;
  return session.totalReps;
}

function formatMetricValue(val: number, metric: AnalyticsMetric): string {
  if (metric === 'maxLoad') return `${fmtNum(val)} kg`;
  if (metric === 'volume') return `${fmtNum(val)} kg vol.`;
  if (metric === 'seconds') return `${Math.round(val)} s`;
  return `${Math.round(val)} pon.`;
}

function formatAxisTick(val: number, metric: AnalyticsMetric): string {
  const num = Number.isInteger(val) ? String(val) : val.toFixed(1);
  if (metric === 'seconds') return `${Math.round(val)}s`;
  if (metric === 'reps') return `${Math.round(val)}`;
  return num;
}

function formatDeltaBadge(
  latest: ExerciseAnalyticsSession,
  prev: ExerciseAnalyticsSession | null,
  exercise: Exercise
): { text: string; tone: 'up' | 'down' | 'flat' } | null {
  if (!prev) return null;
  const isBodyweight = exercise.equipmentType === 'bodyweight';
  const isTimed = exercise.trackingMode === 'seconds';

  if (isBodyweight) {
    const curVal = isTimed ? latest.totalSeconds : latest.totalReps;
    const prevVal = isTimed ? prev.totalSeconds : prev.totalReps;
    const diff = curVal - prevVal;
    const unit = isTimed ? 's' : 'pon.';
    if (diff > 0) return { text: `+${diff} ${unit}`, tone: 'up' };
    if (diff < 0) return { text: `${diff} ${unit}`, tone: 'down' };
    return { text: '=', tone: 'flat' };
  }

  const loadDiff = Number((latest.maxLoad - prev.maxLoad).toFixed(2));
  if (loadDiff > 0) return { text: `+${fmtNum(loadDiff)} kg`, tone: 'up' };
  if (loadDiff < 0) return { text: `${fmtNum(loadDiff)} kg`, tone: 'down' };

  if (!isTimed) {
    const volDiff = Math.round(latest.totalVolume - prev.totalVolume);
    if (volDiff > 0) return { text: `+${volDiff} vol.`, tone: 'up' };
    if (volDiff < 0) return { text: `${volDiff} vol.`, tone: 'down' };
    const repDiff = latest.totalReps - prev.totalReps;
    if (repDiff > 0) return { text: `+${repDiff} pon.`, tone: 'up' };
    if (repDiff < 0) return { text: `${repDiff} pon.`, tone: 'down' };
  } else {
    const secDiff = latest.totalSeconds - prev.totalSeconds;
    if (secDiff > 0) return { text: `+${secDiff} s`, tone: 'up' };
    if (secDiff < 0) return { text: `${secDiff} s`, tone: 'down' };
  }

  return { text: '=', tone: 'flat' };
}

function formatSetsInline(
  session: ExerciseAnalyticsSession,
  exercise: Exercise
): string {
  const isBodyweight = exercise.equipmentType === 'bodyweight';
  const isTimed = exercise.trackingMode === 'seconds';
  return session.sets
    .map((s) => {
      if (isBodyweight) {
        return isTimed ? `${s.durationSeconds}s` : `${s.reps}`;
      }
      const val = isTimed ? `${s.durationSeconds}s` : `${s.reps}`;
      return `${fmtNum(s.loadValue ?? 0)}×${val}`;
    })
    .join(' · ');
}

function formatLastSetPattern(
  session: ExerciseAnalyticsSession,
  exercise: Exercise
): string {
  const isTimed = exercise.trackingMode === 'seconds';
  const count = session.sets.length;
  if (count === 0) return '';
  const values = session.sets.map((s) => (isTimed ? s.durationSeconds : s.reps));
  const first = values[0];
  const allSame = values.every((v) => v === first);
  const unit = isTimed ? 's' : '';
  if (allSame) return `${count}×${first}${unit}`;
  return `${count} ser.`;
}

function isPointPR(
  session: ExerciseAnalyticsSession,
  metric: AnalyticsMetric,
  isBodyweight: boolean
): boolean {
  if (isBodyweight) return session.isVolumePR;
  if (metric === 'maxLoad') return session.isLoadPR;
  if (metric === 'volume') return session.isVolumePR;
  return session.isLoadPR || session.isVolumePR;
}

const TIMEFRAME_OPTIONS: Array<{ id: AnalyticsTimeframe; label: string }> = [
  { id: '1m', label: '1M' },
  { id: '3m', label: '3M' },
  { id: 'all', label: 'SVE' },
];

export function ExerciseAnalyticsSheet({
  exercise,
  workoutLogs,
  onClose,
  onSelectWorkout,
}: ExerciseAnalyticsSheetProps) {
  const gradientId = useId().replace(/:/g, '');
  const svgRef = useRef<SVGSVGElement | null>(null);

  const localAnalytics = useMemo(
    () => (exercise ? buildExerciseAnalyticsFromLogs(exercise, workoutLogs) : null),
    [exercise, workoutLogs]
  );

  const [serverAnalytics, setServerAnalytics] = useState<ExerciseAnalyticsData | null>(null);
  const [timeframe, setTimeframe] = useState<AnalyticsTimeframe>('all');
  const [metric, setMetric] = useState<AnalyticsMetric>('maxLoad');
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [isScrubbing, setIsScrubbing] = useState(false);

  // Hydrate authoritative progression data scoped to user.id on open
  useEffect(() => {
    if (!exercise) {
      setServerAnalytics(null);
      return;
    }

    let cancelled = false;
    setServerAnalytics(null);

    getExerciseAnalyticsAction(exercise.id)
      .then((data) => {
        if (!cancelled && data && data.exerciseId === exercise.id) {
          setServerAnalytics(data);
        }
      })
      .catch(() => {
        // Fallback smoothly to local workoutLogs snapshot if offline
      });

    return () => {
      cancelled = true;
    };
  }, [exercise?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const activeAnalytics =
    exercise && serverAnalytics?.exerciseId === exercise.id
      ? serverAnalytics
      : localAnalytics;

  // Initialize sensible defaults whenever switching exercises
  useEffect(() => {
    if (!exercise) return;
    const isBodyweight = exercise.equipmentType === 'bodyweight';
    const isTimed = exercise.trackingMode === 'seconds';
    setMetric(isBodyweight ? (isTimed ? 'seconds' : 'reps') : 'maxLoad');
    setSelectedIdx(null);
    setIsScrubbing(false);

    const sessions = localAnalytics?.sessions ?? [];
    const cutoff90 = Date.now() - 90 * 24 * 60 * 60 * 1000;
    const hasOlder = sessions.some((s) => new Date(s.completedAt).getTime() < cutoff90);
    const hasRecent = sessions.some((s) => new Date(s.completedAt).getTime() >= cutoff90);
    setTimeframe(hasOlder && hasRecent ? '3m' : 'all');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exercise?.id]);

  const allSessions = activeAnalytics?.sessions ?? [];
  const filteredSessions = useMemo(
    () => filterSessionsByTimeframe(allSessions, timeframe),
    [allSessions, timeframe]
  );

  // Reset scrub selection when timeframe or metric changes
  useEffect(() => {
    setSelectedIdx(null);
    setIsScrubbing(false);
  }, [timeframe, metric]);

  const isBodyweight = exercise?.equipmentType === 'bodyweight';
  const isTimed = exercise?.trackingMode === 'seconds';

  const metricOptions = useMemo<Array<{ id: AnalyticsMetric; label: string }>>(() => {
    if (!exercise) return [];
    if (isBodyweight) {
      return isTimed
        ? [{ id: 'seconds', label: 'Sekunde' }]
        : [{ id: 'reps', label: 'Ponavljanja' }];
    }
    return isTimed
      ? [
          { id: 'maxLoad', label: 'Max kilaža' },
          { id: 'seconds', label: 'Sekunde' },
        ]
      : [
          { id: 'maxLoad', label: 'Max kilaža' },
          { id: 'volume', label: 'Volumen' },
          { id: 'reps', label: 'Ponavljanja' },
        ];
  }, [exercise, isBodyweight, isTimed]);

  const latestSession =
    filteredSessions.length > 0
      ? filteredSessions[filteredSessions.length - 1]
      : null;
  const previousSession =
    filteredSessions.length >= 2
      ? filteredSessions[filteredSessions.length - 2]
      : null;

  const delta =
    exercise && latestSession
      ? formatDeltaBadge(latestSession, previousSession, exercise)
      : null;

  // Best actually logged set (never estimated 1RM)
  const bestLoggedLabel = useMemo(() => {
    if (!exercise || filteredSessions.length === 0) return '—';
    let bestLoad = 0;
    let bestPerf = 0;
    let found = false;

    for (const s of filteredSessions) {
      if (!s.bestSet) continue;
      found = true;
      const perf = isTimed ? s.bestSet.durationSeconds : s.bestSet.reps;
      if (isBodyweight) {
        if (perf > bestPerf) bestPerf = perf;
      } else {
        const load = s.bestSet.loadValue ?? 0;
        if (load > bestLoad || (load === bestLoad && perf > bestPerf)) {
          bestLoad = load;
          bestPerf = perf;
        }
      }
    }

    if (!found) return '—';
    if (isBodyweight) {
      return `${bestPerf} ${TRACKING_UNIT_LABELS[exercise.trackingMode]}`;
    }
    return `${fmtNum(bestLoad)} kg × ${bestPerf}${isTimed ? 's' : ''}`;
  }, [exercise, filteredSessions, isBodyweight, isTimed]);

  // SVG Chart Geometry
  const width = 320;
  const height = 156;
  const padLeft = 40;
  const padRight = 14;
  const padTop = 14;
  const padBottom = 24;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const chartState = useMemo(() => {
    if (filteredSessions.length === 0) {
      return { coords: [], minVal: 0, maxVal: 1, midVal: 0.5, linePath: '', areaPath: '' };
    }

    const vals = filteredSessions.map((s) => getMetricValue(s, metric));
    let minVal = Math.min(...vals);
    let maxVal = Math.max(...vals);

    if (minVal === maxVal) {
      const pad = Math.max(1, minVal * 0.15);
      minVal = Math.max(0, minVal - pad);
      maxVal = maxVal + pad;
    } else {
      const span = maxVal - minVal;
      minVal = Math.max(0, minVal - span * 0.15);
      maxVal = maxVal + span * 0.15;
    }

    const coords = filteredSessions.map((session, idx) => {
      const x =
        filteredSessions.length === 1
          ? padLeft + plotW / 2
          : padLeft + (idx / (filteredSessions.length - 1)) * plotW;
      const val = getMetricValue(session, metric);
      const ratio = (val - minVal) / (maxVal - minVal);
      const y = padTop + plotH - ratio * plotH;
      return {
        x,
        y,
        val,
        session,
        isPR: isPointPR(session, metric, Boolean(isBodyweight)),
      };
    });

    const linePath = coords
      .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(' ');

    const areaPath =
      coords.length > 1
        ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
        : '';

    return {
      coords,
      minVal,
      maxVal,
      midVal: (minVal + maxVal) / 2,
      linePath,
      areaPath,
    };
  }, [filteredSessions, metric, isBodyweight]);

  const activePointIdx =
    chartState.coords.length === 0
      ? null
      : selectedIdx !== null && selectedIdx < chartState.coords.length
        ? selectedIdx
        : chartState.coords.length - 1;
  const activePoint =
    activePointIdx !== null ? chartState.coords[activePointIdx] : null;

  function pickIndexFromPointer(clientX: number) {
    const svg = svgRef.current;
    if (!svg || chartState.coords.length === 0) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0) return;
    const viewX = ((clientX - rect.left) / rect.width) * width;
    let nearestIdx = 0;
    let nearestDist = Infinity;
    for (let i = 0; i < chartState.coords.length; i++) {
      const dist = Math.abs(chartState.coords[i].x - viewX);
      if (dist < nearestDist) {
        nearestDist = dist;
        nearestIdx = i;
      }
    }
    setSelectedIdx(nearestIdx);
  }

  function handleClose() {
    blurActiveElement();
    onClose();
  }

  return (
    <Dialog
      open={Boolean(exercise)}
      onOpenChange={(open) => {
        if (!open) handleClose();
      }}
    >
      <DialogContent
        sheet
        onOpenAutoFocus={(e) => e.preventDefault()}
        className="max-h-[90dvh] px-4"
      >
        {exercise && (
          <div className="space-y-4">
            {/* 1. Header */}
            <DialogHeader className="space-y-1 pr-11">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#D4FF00]">
                Napredak vježbe
              </p>
              <DialogTitle className="font-display text-3xl font-extrabold uppercase leading-[0.98] tracking-tight text-white">
                {exercise.name}
              </DialogTitle>
              <DialogDescription className="font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-400">
                {formatExerciseMetaTags(exercise)}
              </DialogDescription>
            </DialogHeader>

            {/* 2. 3-Cell KPI Strip */}
            <div className="grid grid-cols-3 divide-x divide-white/[0.12] overflow-hidden rounded-xl border border-white/[0.12] bg-black">
              <div className="min-w-0 p-3">
                <p className="font-mono text-[9px] font-bold uppercase tracking-[0.14em] text-zinc-500">
                  Zadnji put
                </p>
                {latestSession ? (
                  <div className="mt-1 space-y-1">
                    <p className="truncate font-mono text-sm font-bold leading-tight tabular-nums text-white">
                      {isBodyweight
                        ? `${isTimed ? latestSession.totalSeconds : latestSession.totalReps} ${isTimed ? 's' : 'pon.'}`
                        : `${fmtNum(latestSession.maxLoad)} kg`}
                    </p>
                    <div className="flex flex-wrap items-center gap-1">
                      {!isBodyweight && (
                        <span className="font-mono text-[10px] leading-none tabular-nums text-zinc-400">
                          {formatLastSetPattern(latestSession, exercise)}
                        </span>
                      )}
                      {delta && (
                        <span
                          className={`inline-flex items-center rounded px-1 py-0.5 font-mono text-[9px] font-bold leading-none tabular-nums ${
                            delta.tone === 'up'
                              ? 'bg-[#D4FF00]/15 text-[#D4FF00]'
                              : delta.tone === 'down'
                                ? 'bg-red-500/15 text-red-300'
                                : 'bg-white/[0.08] text-zinc-400'
                          }`}
                        >
                          {delta.text}
                        </span>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="mt-1 font-mono text-sm font-bold tabular-nums text-zinc-500">
                    —
                  </p>
                )}
              </div>

              <div className="min-w-0 p-3">
                <p className="font-mono text-[9px] font-bold uppercase tracking-[0.14em] text-zinc-500">
                  Najbolji zapis
                </p>
                <p className="mt-1 truncate font-mono text-sm font-bold leading-tight tabular-nums text-[#D4FF00]">
                  {bestLoggedLabel}
                </p>
                <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.08em] text-zinc-500">
                  {timeframe === 'all' ? 'Ukupno' : `U ${timeframe.toUpperCase()}`}
                </p>
              </div>

              <div className="min-w-0 p-3">
                <p className="font-mono text-[9px] font-bold uppercase tracking-[0.14em] text-zinc-500">
                  Treninzi
                </p>
                <p className="mt-1 font-mono text-sm font-bold leading-tight tabular-nums text-white">
                  {filteredSessions.length}
                </p>
                <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.08em] text-zinc-500">
                  {filteredSessions.length === 1 ? 'zapis' : 'zapisa'}
                </p>
              </div>
            </div>

            {/* 3. Timeframe & Metric Segmented Controls */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div
                  role="tablist"
                  aria-label="Vremenski raspon"
                  className="inline-flex rounded-lg border border-white/[0.12] bg-black p-0.5"
                >
                  {TIMEFRAME_OPTIONS.map((opt) => {
                    const active = timeframe === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => {
                          blurActiveElement();
                          setTimeframe(opt.id);
                        }}
                        className={`min-h-[30px] rounded-md px-2.5 font-mono text-[10px] font-bold uppercase tracking-[0.12em] transition-colors ${
                          active
                            ? 'bg-white text-black'
                            : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                {metricOptions.length > 1 ? (
                  <div
                    role="tablist"
                    aria-label="Metrika"
                    className="inline-flex min-w-0 rounded-lg border border-white/[0.12] bg-black p-0.5"
                  >
                    {metricOptions.map((opt) => {
                      const active = metric === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => {
                            blurActiveElement();
                            setMetric(opt.id);
                          }}
                          className={`min-h-[30px] whitespace-nowrap rounded-md px-2 font-mono text-[10px] font-bold uppercase tracking-[0.06em] transition-colors ${
                            active
                              ? 'bg-[#D4FF00] text-black'
                              : 'text-zinc-400 hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                ) : metricOptions.length === 1 ? (
                  <span className="inline-flex min-h-[30px] items-center rounded-md border border-[#D4FF00]/40 bg-[#D4FF00]/10 px-2.5 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#D4FF00]">
                    {metricOptions[0].label}
                  </span>
                ) : null}
              </div>
            </div>

            {/* 4. Interactive Touch-Friendly SVG Trend Chart */}
            <div className="overflow-hidden rounded-xl border border-white/[0.12] bg-black p-3">
              {/* Inline Readout Strip Above Chart */}
              {activePoint ? (
                <div className="mb-2 flex items-start justify-between gap-2 border-b border-white/[0.08] pb-2">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-zinc-400">
                      <span className="tabular-nums">
                        {formatFullDate(activePoint.session.completedAt)}
                      </span>
                      {activePoint.isPR && (
                        <span className="rounded bg-[#D4FF00] px-1 py-0.5 text-[9px] font-bold leading-none text-black">
                          PR
                        </span>
                      )}
                    </div>
                    <p className="truncate font-mono text-[11px] tabular-nums text-zinc-300">
                      {formatSetsInline(activePoint.session, exercise)}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-mono text-sm font-bold leading-tight tabular-nums text-[#D4FF00]">
                      {formatMetricValue(activePoint.val, metric)}
                    </p>
                    <p className="font-mono text-[9px] uppercase tracking-[0.08em] text-zinc-500">
                      {isScrubbing ? 'Odabrano' : 'Zadnji'}
                    </p>
                  </div>
                </div>
              ) : null}

              {filteredSessions.length === 0 ? (
                <div className="flex h-36 items-center justify-center px-4 text-center font-mono text-xs text-zinc-500">
                  Još nema zabilježenih treninga za ovu vježbu.
                </div>
              ) : (
                <svg
                  ref={svgRef}
                  viewBox={`0 0 ${width} ${height}`}
                  role="img"
                  aria-label={`Graf napretka za vježbu ${exercise.name}`}
                  className="h-auto w-full touch-none select-none"
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    setIsScrubbing(true);
                    pickIndexFromPointer(e.clientX);
                  }}
                  onPointerMove={(e) => {
                    if (!isScrubbing && e.buttons === 0) return;
                    pickIndexFromPointer(e.clientX);
                  }}
                  onPointerUp={() => setIsScrubbing(false)}
                  onPointerCancel={() => setIsScrubbing(false)}
                >
                  <defs>
                    <linearGradient
                      id={`volt-area-${gradientId}`}
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="0%" stopColor="#D4FF00" stopOpacity="0.14" />
                      <stop offset="100%" stopColor="#D4FF00" stopOpacity="0" />
                    </linearGradient>
                  </defs>

                  {/* Dashed horizontal gridlines & Y-axis ticks */}
                  {[
                    { val: chartState.maxVal, y: padTop },
                    { val: chartState.midVal, y: padTop + plotH / 2 },
                    { val: chartState.minVal, y: padTop + plotH },
                  ].map((tick, i) => (
                    <g key={i}>
                      <line
                        x1={padLeft}
                        y1={tick.y}
                        x2={width - padRight}
                        y2={tick.y}
                        stroke="rgba(255,255,255,0.08)"
                        strokeDasharray="2 3"
                        strokeWidth="1"
                      />
                      <text
                        x={padLeft - 6}
                        y={tick.y + 3}
                        textAnchor="end"
                        fill="#71717a"
                        fontSize="10"
                        fontFamily="var(--font-mono)"
                      >
                        {formatAxisTick(tick.val, metric)}
                      </text>
                    </g>
                  ))}

                  {/* Vertical crosshair hairline on selected/scrubbed point */}
                  {activePoint && chartState.coords.length > 1 && (
                    <line
                      x1={activePoint.x}
                      y1={padTop}
                      x2={activePoint.x}
                      y2={padTop + plotH}
                      stroke="rgba(255,255,255,0.28)"
                      strokeWidth="1"
                    />
                  )}

                  {/* Volt gradient fill */}
                  {chartState.areaPath && (
                    <path
                      d={chartState.areaPath}
                      fill={`url(#volt-area-${gradientId})`}
                    />
                  )}

                  {/* Sharp Volt line */}
                  {chartState.coords.length > 1 && (
                    <path
                      d={chartState.linePath}
                      fill="none"
                      stroke="#D4FF00"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}

                  {/* Data points (PR markers highlighted) */}
                  {chartState.coords.map((pt, idx) => {
                    const isActive = idx === activePointIdx;
                    if (pt.isPR) {
                      return (
                        <g key={pt.session.workoutId}>
                          <circle
                            cx={pt.x}
                            cy={pt.y}
                            r={isActive ? 7 : 5.5}
                            fill="#000000"
                            stroke="#FFFFFF"
                            strokeWidth="1.5"
                          />
                          <circle
                            cx={pt.x}
                            cy={pt.y}
                            r={isActive ? 4 : 3.2}
                            fill="#D4FF00"
                          />
                        </g>
                      );
                    }
                    return (
                      <circle
                        key={pt.session.workoutId}
                        cx={pt.x}
                        cy={pt.y}
                        r={isActive ? 5 : 3.2}
                        fill="#D4FF00"
                        stroke={isActive ? '#FFFFFF' : '#000000'}
                        strokeWidth={isActive ? '1.5' : '1.25'}
                      />
                    );
                  })}

                  {/* X-axis date ticks */}
                  {chartState.coords.map((pt, idx) => {
                    const total = chartState.coords.length;
                    const show =
                      total <= 4 ||
                      idx === 0 ||
                      idx === total - 1 ||
                      idx === Math.floor((total - 1) / 2);
                    if (!show) return null;
                    return (
                      <text
                        key={`x-${pt.session.workoutId}`}
                        x={pt.x}
                        y={height - 6}
                        textAnchor={
                          total > 1 && idx === 0
                            ? 'start'
                            : total > 1 && idx === total - 1
                              ? 'end'
                              : 'middle'
                        }
                        fill="#71717a"
                        fontSize="10"
                        fontFamily="var(--font-mono)"
                      >
                        {formatShortDate(pt.session.completedAt)}
                      </text>
                    );
                  })}
                </svg>
              )}
            </div>

            {/* 5. Session-by-Session History Log (newest first) */}
            {filteredSessions.length > 0 && (
              <div className="space-y-2 pb-1">
                <div className="flex items-center justify-between px-0.5">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-400">
                    Povijest zapisa
                  </p>
                  {onSelectWorkout && (
                    <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-zinc-500">
                      Dodirni za trening
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  {[...filteredSessions].reverse().map((session) => {
                    const hasPR = session.isLoadPR || session.isVolumePR;
                    const rightSummary = isBodyweight
                      ? `${isTimed ? session.totalSeconds : session.totalReps} ${isTimed ? 's' : 'pon.'}`
                      : isTimed
                        ? `${session.totalSeconds} s`
                        : `${fmtNum(session.totalVolume)} kg`;

                    const rowContent = (
                      <>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="truncate font-mono text-[11px] font-medium tabular-nums text-zinc-300">
                              {formatFullDate(session.completedAt)}
                            </span>
                            {hasPR && (
                              <span className="shrink-0 rounded bg-[#D4FF00]/15 px-1.5 py-0.5 font-mono text-[9px] font-bold leading-none text-[#D4FF00] border border-[#D4FF00]/35">
                                PR
                              </span>
                            )}
                          </div>
                          <div className="flex shrink-0 items-center gap-1 font-mono text-[11px] font-bold tabular-nums text-white">
                            <span>{rightSummary}</span>
                            {onSelectWorkout && (
                              <ChevronRight className="h-3.5 w-3.5 text-zinc-500" />
                            )}
                          </div>
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {session.sets.map((s) => (
                            <span
                              key={`${session.workoutId}-s${s.setNumber}`}
                              className="rounded border border-white/[0.1] bg-[#0C0C0E] px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-zinc-300"
                            >
                              S{s.setNumber}{' '}
                              {isBodyweight
                                ? isTimed
                                  ? `${s.durationSeconds}s`
                                  : `${s.reps} pon.`
                                : `${fmtNum(s.loadValue ?? 0)}×${isTimed ? `${s.durationSeconds}s` : s.reps}`}
                            </span>
                          ))}
                        </div>
                      </>
                    );

                    if (onSelectWorkout) {
                      return (
                        <button
                          key={session.workoutId}
                          type="button"
                          onClick={() => {
                            blurActiveElement();
                            onClose();
                            onSelectWorkout(session.workoutId);
                          }}
                          className="w-full rounded-xl border border-white/[0.12] bg-black px-3 py-2.5 text-left transition-colors hover:border-white/25 active:scale-[0.99]"
                        >
                          {rowContent}
                        </button>
                      );
                    }

                    return (
                      <div
                        key={session.workoutId}
                        className="rounded-xl border border-white/[0.12] bg-black px-3 py-2.5"
                      >
                        {rowContent}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
