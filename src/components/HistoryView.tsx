'use client';

import { useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  Upload,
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
import type { Exercise, WorkoutLog, WorkoutTemplate } from '@/types';

interface HistoryViewProps {
  workoutLogs: WorkoutLog[];
  exercises: Exercise[];
  templates: WorkoutTemplate[];
  onImportBackup: (payload: BackupPayload) => Promise<{
    exercisesCount: number;
    templatesCount: number;
    logsCount: number;
  }>;
}

export function HistoryView({
  workoutLogs,
  exercises,
  templates,
  onImportBackup,
}: HistoryViewProps) {
  const [expandedId, setExpandedId] = useState<string | null>(
    workoutLogs[0]?.id ?? null
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const exerciseMap = new Map(exercises.map((e) => [e.id, e]));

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
        {workoutLogs.length === 0 ? (
          <Card>
            <CardContent className="p-6 text-center text-sm text-zinc-400">
              Još nema spremljenih treninga. Započni prvi trening na kartici Danas.
            </CardContent>
          </Card>
        ) : (
          workoutLogs.map((log) => {
            const isExpanded = expandedId === log.id;
            const completedSets = log.sets.filter((s) => s.completed);
            const symptomCount = log.symptoms?.length ?? 0;

            // Group sets by exerciseId in order of appearance
            const grouped = new Map<string, typeof log.sets>();
            for (const s of log.sets) {
              const arr = grouped.get(s.exerciseId) ?? [];
              arr.push(s);
              grouped.set(s.exerciseId, arr);
            }

            return (
              <Card key={log.id} className="overflow-hidden bg-zinc-900/85">
                <button
                  type="button"
                  onClick={() => setExpandedId(isExpanded ? null : log.id)}
                  className="flex w-full items-center justify-between gap-3 p-4 text-left"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-base font-semibold text-zinc-100">
                        {log.templateName}
                      </p>
                      {symptomCount > 0 && (
                        <Badge variant="warning" className="gap-1">
                          <AlertTriangle className="h-3 w-3" />
                          {symptomCount}
                        </Badge>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-400">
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
                            <p className="font-semibold text-zinc-200">
                              {ex?.name ?? exId}
                            </p>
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
                                    className={`rounded-lg border px-2 py-1 ${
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
          })
        )}
      </div>
    </div>
  );
}
