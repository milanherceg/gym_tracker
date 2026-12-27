'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Download,
  Lock,
  LogOut,
  Settings,
  TrendingUp,
  Upload,
} from 'lucide-react';
import type { BackupPayload } from '@/app/actions';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  formatCroatianDate,
  formatDuration,
  formatLoadDisplay,
  isBilateralSimultaneousExercise,
  TRACKING_UNIT_LABELS,
} from '@/labels';
import type { ExerciseCatalogSummary } from '@/lib/analytics-shared';
import { getLocalDateKey, getWeeklyWorkoutCount } from '@/lib/progress';
import { blurActiveElement } from '@/lib/utils';
import type {
  BackRoutineLog,
  Exercise,
  StretchLog,
  WorkoutLog,
  WorkoutTemplate,
} from '@/types';

interface HistoryViewProps {
  workoutLogs: WorkoutLog[];
  stretchLogs: StretchLog[];
  backRoutineLogs: BackRoutineLog[];
  exercises: Exercise[];
  templates: WorkoutTemplate[];
  exerciseSummaries: Record<string, ExerciseCatalogSummary>;
  focusWorkoutId?: string | null;
  onClearFocusWorkout?: () => void;
  hasPin: boolean;
  onOpenPinSettings: () => void;
  onSignOut: () => void;
  onOpenProgress: (exercise: Exercise) => void;
  onImportBackup: (payload: BackupPayload) => Promise<{
    exercisesCount: number;
    templatesCount: number;
    logsCount: number;
  }>;
}

function formatSummaryDelta(
  ex: Exercise,
  summary: ExerciseCatalogSummary
): { text: string; tone: 'up' | 'down' | 'flat' } {
  if (summary.sessionCount < 2) {
    return { text: '1. put', tone: 'flat' };
  }
  const isBodyweight = ex.equipmentType === 'bodyweight';
  const isTimed = ex.trackingMode === 'seconds';
  if (isBodyweight) {
    const cur = isTimed ? summary.lastTotalSeconds : summary.lastTotalReps;
    const prev = isTimed
      ? (summary.prevTotalSeconds ?? cur)
      : (summary.prevTotalReps ?? cur);
    const diff = cur - prev;
    const unit = isTimed ? 's' : 'pon.';
    if (diff > 0) return { text: `+${diff} ${unit}`, tone: 'up' };
    if (diff < 0) return { text: `${diff} ${unit}`, tone: 'down' };
    return { text: '=', tone: 'flat' };
  }

  const curLoad = summary.lastLoad ?? 0;
  const prevLoad = summary.prevLoad ?? curLoad;
  const loadDiff = Number((curLoad - prevLoad).toFixed(2));
  if (loadDiff > 0) {
    const txt = Number.isInteger(loadDiff) ? String(loadDiff) : loadDiff.toFixed(1);
    return { text: `+${txt} kg`, tone: 'up' };
  }
  if (loadDiff < 0) {
    const txt = Number.isInteger(loadDiff) ? String(loadDiff) : loadDiff.toFixed(1);
    return { text: `${txt} kg`, tone: 'down' };
  }
  if (!isTimed && summary.prevTotalVolume !== null) {
    const volDiff = Math.round(summary.lastTotalVolume - summary.prevTotalVolume);
    if (volDiff > 0) return { text: `+${volDiff} vol.`, tone: 'up' };
    if (volDiff < 0) return { text: `${volDiff} vol.`, tone: 'down' };
  }
  return { text: '=', tone: 'flat' };
}

const WEEKDAY_LABELS = ['Pon', 'Uto', 'Sri', 'Čet', 'Pet', 'Sub', 'Ned'];

export function HistoryView({
  workoutLogs,
  stretchLogs,
  backRoutineLogs,
  exercises,
  templates,
  exerciseSummaries,
  focusWorkoutId,
  onClearFocusWorkout,
  hasPin,
  onOpenPinSettings,
  onSignOut,
  onOpenProgress,
  onImportBackup,
}: HistoryViewProps) {
  const [expandedId, setExpandedId] = useState<string | null>(
    workoutLogs[0]?.id ?? null
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const exerciseMap = useMemo(
    () => new Map(exercises.map((e) => [e.id, e])),
    [exercises]
  );

  const trackedQuickExercises = useMemo(() => {
    return exercises
      .map((ex) => ({ exercise: ex, summary: exerciseSummaries[ex.id] }))
      .filter(
        (entry): entry is { exercise: Exercise; summary: ExerciseCatalogSummary } =>
          Boolean(entry.summary && entry.summary.sessionCount > 0)
      )
      .sort((a, b) => {
        if (b.summary.sessionCount !== a.summary.sessionCount) {
          return b.summary.sessionCount - a.summary.sessionCount;
        }
        const aTime = a.summary.lastDate ? new Date(a.summary.lastDate).getTime() : 0;
        const bTime = b.summary.lastDate ? new Date(b.summary.lastDate).getTime() : 0;
        return bTime - aTime;
      })
      .slice(0, 6);
  }, [exercises, exerciseSummaries]);

  useEffect(() => {
    if (!focusWorkoutId) return;
    setExpandedId(focusWorkoutId);
    const rafId = window.requestAnimationFrame(() => {
      cardRefs.current[focusWorkoutId]?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    });
    onClearFocusWorkout?.();
    return () => window.cancelAnimationFrame(rafId);
  }, [focusWorkoutId, onClearFocusWorkout]);

  const stretchDateKeys = useMemo(
    () => new Set(stretchLogs.map((s) => getLocalDateKey(s.completedAt))),
    [stretchLogs]
  );

  const backRoutineDateKeys = useMemo(
    () => new Set(backRoutineLogs.map((b) => getLocalDateKey(b.completedAt))),
    [backRoutineLogs]
  );

  const standaloneRoutineLogs = useMemo(() => {
    const workoutDateKeys = new Set(
      workoutLogs.map((w) => getLocalDateKey(w.completedAt))
    );

    const entries: Array<{
      id: string;
      kind: 'stretch' | 'back';
      completedAt: string;
      durationSeconds: number;
    }> = [];

    for (const s of stretchLogs) {
      if (!workoutDateKeys.has(getLocalDateKey(s.completedAt))) {
        entries.push({
          id: `stretch-${s.id}`,
          kind: 'stretch',
          completedAt: s.completedAt,
          durationSeconds: s.durationSeconds,
        });
      }
    }

    for (const b of backRoutineLogs) {
      if (!workoutDateKeys.has(getLocalDateKey(b.completedAt))) {
        entries.push({
          id: `back-${b.id}`,
          kind: 'back',
          completedAt: b.completedAt,
          durationSeconds: b.durationSeconds,
        });
      }
    }

    return entries.sort(
      (a, b) =>
        new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime()
    );
  }, [stretchLogs, backRoutineLogs, workoutLogs]);

  const weeklyCount = useMemo(
    () => getWeeklyWorkoutCount(workoutLogs),
    [workoutLogs]
  );

  // Map YYYY-MM-DD -> newest workout log id for that day
  const dayWorkoutMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const log of workoutLogs) {
      const key = getLocalDateKey(log.completedAt);
      if (!map.has(key)) {
        map.set(key, log.id);
      }
    }
    return map;
  }, [workoutLogs]);

  const calendarCells = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const firstDay = new Date(year, month, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const startOffset = (firstDay.getDay() + 6) % 7;

    const cells: Array<{ day: number | null; dateKey: string | null }> = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push({ day: null, dateKey: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ day: d, dateKey: key });
    }
    return cells;
  }, [calendarMonth]);

  const monthLabel = useMemo(() => {
    const label = new Intl.DateTimeFormat('hr-HR', {
      month: 'long',
      year: 'numeric',
    }).format(calendarMonth);
    return label.charAt(0).toUpperCase() + label.slice(1);
  }, [calendarMonth]);

  const todayKey = getLocalDateKey(new Date());

  function handleSelectCalendarDay(logId: string) {
    setExpandedId(logId);
    window.requestAnimationFrame(() => {
      cardRefs.current[logId]?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    });
  }

  function handleExportJson() {
    const payload: BackupPayload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      exercises,
      templates,
      workoutLogs,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `gym-backup-${dateStamp}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage('JSON backup je preuzet.');
  }

  async function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setStatusMessage(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as BackupPayload;
      if (!parsed || typeof parsed !== 'object') {
        throw new Error('Neispravan JSON format.');
      }
      const res = await onImportBackup(parsed);
      setStatusMessage(
        `Uvezeno: ${res.exercisesCount} vježbi, ${res.templatesCount} predložaka, ${res.logsCount} treninga.`
      );
    } catch {
      setStatusMessage('Greška pri uvozu JSON datoteke. Provjeri format.');
    } finally {
      setImporting(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  }

  return (
    <div className="space-y-5 pb-6">
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-1">
          <h2 className="font-display text-4xl font-extrabold uppercase tracking-tight text-white">
            Povijest
          </h2>
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500">
            Kronološki pregled treninga
          </p>
        </div>

        <Button
          type="button"
          size="icon"
          variant="outline"
          aria-label="Postavke"
          onClick={() => setSettingsOpen(true)}
        >
          <Settings className="h-4.5 w-4.5" />
        </Button>
      </div>

      {/* Weekly Rhythm Card */}
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-400">
                Tjedni ritam (pon–ned)
              </p>
              <p className="mt-1 font-mono text-base font-bold tabular-nums text-white">
                {weeklyCount} / 4 treninga
              </p>
            </div>
            <div className="flex items-center gap-1.5" aria-hidden="true">
              {[0, 1, 2, 3].map((idx) => (
                <span
                  key={idx}
                  className={`h-2 w-6 rounded-[1px] transition-colors ${
                    idx < weeklyCount
                      ? 'bg-[#D4FF00] volt-segment-glow'
                      : 'bg-white/[0.12]'
                  }`}
                />
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Clean Monthly Calendar */}
      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="flex items-center justify-between">
            <button
              type="button"
              aria-label="Prethodni mjesec"
              onClick={() =>
                setCalendarMonth(
                  (prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1)
                )
              }
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.08] bg-[#0c0c0f] text-zinc-300 transition-all hover:bg-white/[0.08] active:scale-[0.97]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="text-sm font-semibold tabular-nums text-zinc-100">
              {monthLabel}
            </span>
            <button
              type="button"
              aria-label="Sljedeći mjesec"
              onClick={() =>
                setCalendarMonth(
                  (prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1)
                )
              }
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.08] bg-[#0c0c0f] text-zinc-300 transition-all hover:bg-white/[0.08] active:scale-[0.97]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-zinc-500">
            {WEEKDAY_LABELS.map((wd) => (
              <div key={wd} className="py-1">
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1 text-center">
            {calendarCells.map((cell, idx) => {
              if (!cell.day || !cell.dateKey) {
                return <div key={`empty-${idx}`} className="h-9" />;
              }
              const logId = dayWorkoutMap.get(cell.dateKey);
              const isToday = cell.dateKey === todayKey;

              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  disabled={!logId}
                  onClick={() => logId && handleSelectCalendarDay(logId)}
                  aria-label={
                    logId
                      ? `Otvori trening za ${cell.day}.`
                      : `${cell.day}. bez treninga`
                  }
                  className={`relative flex h-9 flex-col items-center justify-center rounded-xl text-xs tabular-nums transition-all ${
                    logId
                      ? 'cursor-pointer bg-[#0c0c0f] font-semibold text-white hover:bg-white/[0.08] active:scale-[0.96]'
                      : 'cursor-default text-zinc-500'
                  } ${isToday ? 'ring-1 ring-white/25' : ''}`}
                >
                  <span>{cell.day}</span>
                  {logId && (
                    <span className="mt-0.5 h-1.5 w-1.5 rounded-full bg-[#D4FF00]" />
                  )}
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Quick-Access Exercise Analytics ("Praćenje vježbi") */}
      {trackedQuickExercises.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between px-0.5">
            <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-zinc-400">
              Praćenje vježbi
            </h3>
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-zinc-500">
              Top {trackedQuickExercises.length}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {trackedQuickExercises.map(({ exercise: ex, summary }) => {
              const isBodyweight = ex.equipmentType === 'bodyweight';
              const isTimed = ex.trackingMode === 'seconds';
              const delta = formatSummaryDelta(ex, summary);
              const load = formatLoadDisplay(ex.equipmentType, summary.lastLoad, {
                bilateral: isBilateralSimultaneousExercise(ex),
              });
              const readout = isBodyweight
                ? `${isTimed ? summary.lastTotalSeconds : summary.lastTotalReps} ${TRACKING_UNIT_LABELS[ex.trackingMode]}`
                : `${load.primary}${summary.lastReps !== null ? ` × ${summary.lastReps}` : ''}`;

              return (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => {
                    blurActiveElement();
                    onOpenProgress(ex);
                  }}
                  className="flex min-w-0 flex-col justify-between gap-2 rounded-xl border border-white/[0.12] bg-[#0C0C0E] p-3 text-left transition-colors hover:border-white/25 active:scale-[0.98]"
                >
                  <div className="flex w-full items-start justify-between gap-1.5">
                    <span className="line-clamp-2 text-xs font-semibold leading-snug text-white">
                      {ex.name}
                    </span>
                    <TrendingUp className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D4FF00]" />
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="truncate font-mono text-[11px] font-bold tabular-nums text-zinc-200">
                      {readout}
                    </span>
                    <span
                      className={`shrink-0 rounded px-1 py-0.5 font-mono text-[9px] font-bold leading-none tabular-nums ${
                        delta.tone === 'up'
                          ? 'bg-[#D4FF00]/15 text-[#D4FF00]'
                          : delta.tone === 'down'
                            ? 'bg-red-500/15 text-red-300'
                            : 'bg-white/[0.08] text-zinc-400'
                      }`}
                    >
                      {delta.text}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Workout Logs List */}
      <div className="space-y-3">
        {workoutLogs.length === 0 && standaloneRoutineLogs.length === 0 ? (
          <Card>
            <CardContent className="p-6 text-center text-sm text-zinc-400">
              Još nema spremljenih treninga. Započni prvi trening na kartici Danas.
            </CardContent>
          </Card>
        ) : (
          <>
            {workoutLogs.map((log) => {
              const isExpanded = expandedId === log.id;
              const completedSets = log.sets.filter((s) => s.completed);
              const dateKey = getLocalDateKey(log.completedAt);
              const hasStretchOnDay = stretchDateKeys.has(dateKey);
              const hasBackOnDay = backRoutineDateKeys.has(dateKey);

              const grouped = new Map<string, typeof log.sets>();
              for (const s of log.sets) {
                const arr = grouped.get(s.exerciseId) ?? [];
                arr.push(s);
                grouped.set(s.exerciseId, arr);
              }

              return (
                <Card
                  key={log.id}
                  ref={(el) => {
                    cardRefs.current[log.id] = el;
                  }}
                  className="overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : log.id)}
                    className="flex w-full items-center justify-between gap-3 p-4 text-left transition-all active:scale-[0.98]"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-base font-semibold tracking-tight text-zinc-50">
                          {log.templateName}
                        </p>
                        {hasBackOnDay && (
                          <Badge variant="default" className="shrink-0">
                            Leđa ✓
                          </Badge>
                        )}
                        {hasStretchOnDay && (
                          <Badge variant="default" className="shrink-0">
                            Istezanje ✓
                          </Badge>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums text-zinc-400">
                        <span className="flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5" />
                          {formatCroatianDate(log.completedAt)}
                        </span>
                        <span className="flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" />
                          {formatDuration(log.durationSeconds)}
                        </span>
                        <span>{completedSets.length} serija</span>
                      </div>
                    </div>
                    {isExpanded ? (
                      <ChevronUp className="h-5 w-5 shrink-0 text-zinc-500" />
                    ) : (
                      <ChevronDown className="h-5 w-5 shrink-0 text-zinc-500" />
                    )}
                  </button>

                  {isExpanded && (
                    <div className="space-y-2.5 border-t border-white/[0.06] bg-black/50 p-4 text-xs">
                      <div className="space-y-2">
                        {Array.from(grouped.entries()).map(([exId, sets]) => {
                          const ex = exerciseMap.get(exId);
                          return (
                            <div
                              key={exId}
                              className="rounded-2xl border border-white/[0.06] bg-zinc-900/60 p-3"
                            >
                              {ex ? (
                                <button
                                  type="button"
                                  aria-label={`Napredak: ${ex.name}`}
                                  onClick={() => {
                                    blurActiveElement();
                                    onOpenProgress(ex);
                                  }}
                                  className="flex w-full items-center justify-between gap-2 text-left transition-colors hover:text-[#D4FF00]"
                                >
                                  <span className="truncate font-semibold text-zinc-100">
                                    {ex.name}
                                  </span>
                                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/[0.12] bg-black text-[#D4FF00]">
                                    <TrendingUp className="h-3.5 w-3.5" />
                                  </span>
                                </button>
                              ) : (
                                <p className="font-semibold text-zinc-100">{exId}</p>
                              )}
                              <div className="mt-1.5 flex flex-wrap gap-1.5">
                                {sets.map((s, idx) => {
                                  const load = formatLoadDisplay(
                                    s.equipmentType,
                                    s.loadValue,
                                    { bilateral: isBilateralSimultaneousExercise(ex) }
                                  );
                                  const unit = TRACKING_UNIT_LABELS[s.trackingMode];
                                  return (
                                    <span
                                      key={idx}
                                      className={`rounded-md border px-2 py-1 font-mono text-[11px] tabular-nums ${
                                        s.completed
                                          ? 'border-[#D4FF00]/30 bg-[#D4FF00]/10 text-[#D4FF00]'
                                          : 'border-white/[0.08] bg-black text-zinc-500 line-through'
                                      }`}
                                    >
                                      {s.equipmentType === 'bodyweight'
                                        ? `${s.value} ${unit}`
                                        : `${load.primary} × ${s.value} ${unit}`}
                                    </span>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {log.note && (
                        <div className="rounded-2xl border border-white/[0.06] bg-zinc-900/60 p-3 text-zinc-300">
                          <span className="font-semibold text-zinc-400">Bilješka: </span>
                          {log.note}
                        </div>
                      )}
                    </div>
                  )}
                </Card>
              );
            })}

            {standaloneRoutineLogs.map((entry) => (
              <Card key={entry.id}>
                <div className="flex items-center justify-between gap-3 p-4">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-semibold text-zinc-100">
                        {entry.kind === 'back' ? 'Stabilizacija leđa' : 'Kratko istezanje'}
                      </p>
                      <Badge variant="default" className="shrink-0">
                        {entry.kind === 'back' ? 'Leđa ✓' : 'Istezanje ✓'}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums text-zinc-400">
                      <span className="flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        {formatCroatianDate(entry.completedAt)}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        {formatDuration(entry.durationSeconds)}
                      </span>
                    </div>
                  </div>
                </div>
              </Card>
            ))}
          </>
        )}
      </div>

      {/* Settings Bottom Sheet (NO email displayed anywhere) */}
      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent sheet onOpenAutoFocus={(e) => e.preventDefault()}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Settings className="h-4.5 w-4.5 text-[#D4FF00]" />
              Postavke
            </DialogTitle>
            <DialogDescription>
              PIN zaključavanje, sigurnosna kopija i odjava.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-5 space-y-4">
            {/* PIN Settings */}
            <div className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.12] bg-black p-4">
              <div className="flex items-center gap-2.5">
                <Lock className="h-4 w-4 text-[#D4FF00]" />
                <div>
                  <p className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-white">
                    PIN zaključavanje
                  </p>
                  <p className="text-xs text-zinc-400">
                    {hasPin ? 'Uključeno na ovom uređaju' : 'Nije postavljeno'}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setSettingsOpen(false);
                  onOpenPinSettings();
                }}
              >
                {hasPin ? 'Uredi' : 'Postavi'}
              </Button>
            </div>

            {/* JSON Backup */}
            <div className="space-y-2.5 rounded-xl border border-white/[0.12] bg-black p-4">
              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-white">
                Sigurnosna kopija
              </p>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" size="sm" onClick={handleExportJson}>
                  <Download className="h-4 w-4" />
                  Izvezi JSON
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={importing}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="h-4 w-4" />
                  {importing ? 'Uvoz...' : 'Uvezi JSON'}
                </Button>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={handleImportFile}
              />
              {statusMessage && (
                <p className="rounded-lg border border-[#D4FF00]/30 bg-[#0C0C0E] px-3 py-2 font-mono text-[11px] text-[#D4FF00]">
                  {statusMessage}
                </p>
              )}
            </div>

            {/* Sign Out */}
            <Button
              type="button"
              variant="outline"
              className="w-full border-red-500/30 bg-red-500/10 text-red-300 hover:bg-red-500/20"
              onClick={onSignOut}
            >
              <LogOut className="h-4 w-4" />
              Odjava
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
