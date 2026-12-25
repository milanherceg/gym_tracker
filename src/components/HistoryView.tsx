'use client';

import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Download,
  Scale,
  TrendingUp,
  Upload,
  Zap,
} from 'lucide-react';
import type { BackupPayload } from '@/app/actions';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  formatCroatianDate,
  formatDuration,
  formatLoadDisplay,
  SYMPTOM_SEVERITY_LABELS,
  SYMPTOM_TYPE_LABELS,
  TRACKING_UNIT_LABELS,
} from '@/labels';
import { getLocalDateKey, getWeeklyWorkoutCount } from '@/lib/progress';
import type { Exercise, StretchLog, WorkoutLog, WorkoutTemplate } from '@/types';

interface HistoryViewProps {
  workoutLogs: WorkoutLog[];
  stretchLogs: StretchLog[];
  exercises: Exercise[];
  templates: WorkoutTemplate[];
  onOpenProgress: (exercise: Exercise) => void;
  onImportBackup: (payload: BackupPayload) => Promise<{
    exercisesCount: number;
    templatesCount: number;
    logsCount: number;
  }>;
}

const WEEKDAY_LABELS = ['Pon', 'Uto', 'Sri', 'Čet', 'Pet', 'Sub', 'Ned'];

export function HistoryView({
  workoutLogs,
  stretchLogs,
  exercises,
  templates,
  onOpenProgress,
  onImportBackup,
}: HistoryViewProps) {
  const [expandedId, setExpandedId] = useState<string | null>(
    workoutLogs[0]?.id ?? null
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Monthly calendar state (defaults to current month)
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const exerciseMap = useMemo(
    () => new Map(exercises.map((e) => [e.id, e])),
    [exercises]
  );

  const stretchDateKeys = useMemo(
    () => new Set(stretchLogs.map((s) => getLocalDateKey(s.completedAt))),
    [stretchLogs]
  );

  const stretchOnlyLogs = useMemo(() => {
    const workoutDateKeys = new Set(
      workoutLogs.map((w) => getLocalDateKey(w.completedAt))
    );
    return stretchLogs.filter(
      (s) => !workoutDateKeys.has(getLocalDateKey(s.completedAt))
    );
  }, [stretchLogs, workoutLogs]);

  const weeklyCount = useMemo(
    () => getWeeklyWorkoutCount(workoutLogs),
    [workoutLogs]
  );

  // Map YYYY-MM-DD -> { logId (newest for that day), hasSymptom }
  const dayWorkoutMap = useMemo(() => {
    const map = new Map<string, { logId: string; hasSymptom: boolean }>();
    for (const log of workoutLogs) {
      const key = getLocalDateKey(log.completedAt);
      const hasSymptom = (log.symptoms?.length ?? 0) > 0;
      const existing = map.get(key);
      if (!existing) {
        map.set(key, { logId: log.id, hasSymptom });
      } else if (hasSymptom && !existing.hasSymptom) {
        map.set(key, { logId: existing.logId, hasSymptom: true });
      }
    }
    return map;
  }, [workoutLogs]);

  // Calendar grid cells (Monday-first)
  const calendarCells = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const firstDay = new Date(year, month, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    // Monday = 0, Sunday = 6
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

  // Latest morning weight & recent 8 energy values (chronological oldest -> newest)
  const latestWeightLog = useMemo(
    () => workoutLogs.find((l) => l.morningWeightKg !== null) ?? null,
    [workoutLogs]
  );

  const recentEnergyLogs = useMemo(() => {
    return workoutLogs
      .filter((l) => l.energyLevel !== null)
      .slice(0, 8)
      .reverse();
  }, [workoutLogs]);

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
    a.download = `safe-guard-backup-${dateStamp}.json`;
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
    <div className="space-y-5 pb-24">
      <div>
        <h2 className="text-lg font-bold text-zinc-50">Povijest i Backup</h2>
        <p className="text-xs text-zinc-400">
          Kronološki pregled treninga i osobni JSON izvoz/uvoz
        </p>
      </div>

      {/* Weekly Rhythm Card */}
      <Card className="bg-zinc-900/90">
        <CardContent className="p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Tjedni ritam (pon–ned)
              </p>
              <p className="mt-0.5 text-base font-bold tabular-nums text-zinc-50">
                Ovaj tjedan: {weeklyCount} / 4 treninga
              </p>
            </div>
            <div className="flex items-center gap-1.5" aria-hidden="true">
              {[0, 1, 2, 3].map((idx) => (
                <span
                  key={idx}
                  className={`h-3 w-6 rounded-full transition-colors ${
                    idx < weeklyCount
                      ? 'bg-emerald-500 shadow-xs shadow-emerald-500/40'
                      : 'bg-zinc-800'
                  }`}
                />
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Compact Monthly Calendar */}
      <Card className="bg-zinc-900/90">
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
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950 text-zinc-300 hover:bg-zinc-800"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="text-sm font-semibold text-zinc-100">{monthLabel}</span>
            <button
              type="button"
              aria-label="Sljedeći mjesec"
              onClick={() =>
                setCalendarMonth(
                  (prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1)
                )
              }
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950 text-zinc-300 hover:bg-zinc-800"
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
              const info = dayWorkoutMap.get(cell.dateKey);
              const isToday = cell.dateKey === todayKey;

              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  disabled={!info}
                  onClick={() => info && handleSelectCalendarDay(info.logId)}
                  aria-label={
                    info
                      ? `Otvori trening za ${cell.day}.`
                      : `${cell.day}. bez treninga`
                  }
                  className={`relative flex h-9 flex-col items-center justify-center rounded-xl text-xs tabular-nums transition-all ${
                    info
                      ? 'cursor-pointer bg-zinc-950/90 font-semibold text-zinc-100 hover:bg-zinc-800 active:scale-[0.96]'
                      : 'cursor-default text-zinc-500'
                  } ${isToday ? 'ring-1 ring-zinc-600' : ''}`}
                >
                  <span>{cell.day}</span>
                  {info && (
                    <span
                      className={`mt-0.5 h-1.5 w-1.5 rounded-full ${
                        info.hasSymptom ? 'bg-amber-400' : 'bg-emerald-400'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-end gap-3 text-[11px] text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              Bez simptoma
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              Sa simptomom
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Energy & Morning Weight Strip */}
      <Card className="bg-zinc-900/90">
        <CardContent className="grid grid-cols-2 gap-3 p-4">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              <Scale className="h-3.5 w-3.5 text-emerald-400" />
              <span className="truncate">Jutarnja težina</span>
            </div>
            <p className="text-lg font-bold tabular-nums text-zinc-50">
              {latestWeightLog?.morningWeightKg != null
                ? `${latestWeightLog.morningWeightKg} kg`
                : '—'}
            </p>
          </div>

          <div className="min-w-0 space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              <Zap className="h-3.5 w-3.5 text-emerald-400" />
              <span className="truncate">Energija (1–5)</span>
            </div>
            {recentEnergyLogs.length === 0 ? (
              <p className="text-sm text-zinc-500">—</p>
            ) : (
              <div className="flex items-end gap-1.5 pt-0.5">
                {recentEnergyLogs.map((l) => {
                  const val = l.energyLevel ?? 0;
                  const heightPx = Math.max(6, val * 5);
                  return (
                    <div
                      key={l.id}
                      className="flex flex-col items-center gap-0.5"
                      title={`Energija: ${val}/5`}
                    >
                      <div
                        className={`w-2.5 rounded-sm ${
                          val >= 4
                            ? 'bg-emerald-400'
                            : val === 3
                              ? 'bg-zinc-400'
                              : 'bg-amber-400'
                        }`}
                        style={{ height: `${heightPx}px` }}
                      />
                      <span className="text-[10px] leading-none tabular-nums text-zinc-400">
                        {val}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Backup Controls */}
      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="grid grid-cols-2 gap-2.5">
            <Button variant="outline" onClick={handleExportJson}>
              <Download className="h-4 w-4" />
              Izvezi JSON backup
            </Button>
            <Button
              variant="secondary"
              disabled={importing}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="h-4 w-4" />
              {importing ? 'Uvoz...' : 'Uvezi JSON backup'}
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
            <p className="rounded-xl bg-zinc-950 px-3 py-2 text-xs text-emerald-300">
              {statusMessage}
            </p>
          )}
        </CardContent>
      </Card>

      {/* Workout Logs List */}
      <div className="space-y-3">
        {workoutLogs.length === 0 && stretchOnlyLogs.length === 0 ? (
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
              const symptomCount = log.symptoms?.length ?? 0;
              const hasStretchOnDay = stretchDateKeys.has(getLocalDateKey(log.completedAt));

            // Group sets by exerciseId in order of appearance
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
                className="overflow-hidden bg-zinc-900/85"
              >
                <button
                  type="button"
                  onClick={() => setExpandedId(isExpanded ? null : log.id)}
                  className="flex w-full items-center justify-between gap-3 p-4 text-left transition-transform active:scale-[0.99]"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-base font-semibold text-zinc-100">
                        {log.templateName}
                      </p>
                      {hasStretchOnDay && (
                        <Badge variant="default" className="shrink-0">
                          Istezanje ✓
                        </Badge>
                      )}
                      {symptomCount > 0 && (
                        <Badge variant="warning" className="gap-1">
                          <AlertTriangle className="h-3 w-3" />
                          {symptomCount}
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
                  <div className="space-y-3 border-t border-zinc-800 bg-zinc-950/60 p-4 text-xs">
                    {/* Pre-Check & Post-Check */}
                    <div className="grid grid-cols-2 gap-2 rounded-xl border border-zinc-800 bg-zinc-900/70 p-3">
                      <div>
                        <p className="font-semibold text-zinc-400">Pre-Check</p>
                        <p className="mt-1 text-zinc-200">
                          Obrok u 5:15:{' '}
                          {log.mealAt515 === null ? '—' : log.mealAt515 ? 'Da' : 'Ne'}
                        </p>
                        <p className="text-zinc-200">
                          Energija: {log.energyLevel ?? '—'}/5
                        </p>
                        {log.morningWeightKg !== null && (
                          <p className="text-zinc-200">
                            Težina: {log.morningWeightKg} kg
                          </p>
                        )}
                      </div>

                      {log.postCheck && (
                        <div>
                          <p className="font-semibold text-zinc-400">Post-Check</p>
                          <p className="mt-1 text-zinc-200">
                            Disanje: {log.postCheck.breathingOk ? 'OK' : 'Ne'} · Leđa:{' '}
                            {log.postCheck.backOk ? 'OK' : 'Ne'}
                          </p>
                          <p className="text-zinc-200">
                            Pupak: {log.postCheck.navelOk ? 'OK' : 'Ne'} · Vrtoglavica:{' '}
                            {log.postCheck.dizziness ? 'Da' : 'Ne'}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Symptoms */}
                    {log.symptoms && log.symptoms.length > 0 && (
                      <div className="space-y-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3">
                        <p className="font-semibold text-amber-300">Prijavljeni simptomi</p>
                        {log.symptoms.map((sym) => (
                          <p key={sym.id} className="text-amber-200">
                            • {exerciseMap.get(sym.exerciseId)?.name ?? sym.exerciseId}:{' '}
                            {SYMPTOM_TYPE_LABELS[sym.type]} (
                            {SYMPTOM_SEVERITY_LABELS[sym.severity]})
                          </p>
                        ))}
                      </div>
                    )}

                    {/* Sets grouped by exercise */}
                    <div className="space-y-2">
                      {Array.from(grouped.entries()).map(([exId, sets]) => {
                        const ex = exerciseMap.get(exId);
                        return (
                          <div
                            key={exId}
                            className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <p className="font-semibold text-zinc-200">
                                {ex?.name ?? exId}
                              </p>
                              {ex && (
                                <button
                                  type="button"
                                  aria-label={`Napredak: ${ex.name}`}
                                  onClick={() => onOpenProgress(ex)}
                                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950 text-emerald-400 hover:bg-zinc-800"
                                >
                                  <TrendingUp className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                            <div className="mt-1 flex flex-wrap gap-1.5">
                              {sets.map((s, idx) => {
                                const load = formatLoadDisplay(
                                  s.equipmentType,
                                  s.loadValue
                                );
                                const unit = TRACKING_UNIT_LABELS[s.trackingMode];
                                return (
                                  <span
                                    key={idx}
                                    className={`rounded-lg border px-2 py-1 tabular-nums ${
                                      s.completed
                                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                                        : 'border-zinc-800 bg-zinc-950 text-zinc-500 line-through'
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
                      <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3 text-zinc-300">
                        <span className="font-semibold text-zinc-400">Bilješka: </span>
                        {log.note}
                      </div>
                    )}
                  </div>
                )}
              </Card>
            );
          })}

            {stretchOnlyLogs.map((sLog) => (
              <Card key={sLog.id} className="bg-zinc-900/75">
                <div className="flex items-center justify-between gap-3 p-4">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-semibold text-zinc-100">
                        Kratko istezanje
                      </p>
                      <Badge variant="default" className="shrink-0">
                        Istezanje ✓
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums text-zinc-400">
                      <span className="flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        {formatCroatianDate(sLog.completedAt)}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        {formatDuration(sLog.durationSeconds)}
                      </span>
                    </div>
                  </div>
                </div>
              </Card>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
