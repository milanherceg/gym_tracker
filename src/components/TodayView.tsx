'use client';

import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronRight,
  Edit3,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatCroatianDate, TRACKING_UNIT_LABELS } from '@/labels';
import { getRecommendedTemplateId } from '@/lib/rotation';
import type {
  ActiveWorkoutDraft,
  Exercise,
  PreCheckData,
  TemplateItem,
  WorkoutLog,
  WorkoutTemplate,
} from '@/types';

interface TodayViewProps {
  templates: WorkoutTemplate[];
  exercises: Exercise[];
  workoutLogs: WorkoutLog[];
  draft: ActiveWorkoutDraft | null;
  onStartWorkout: (template: WorkoutTemplate, preCheck: PreCheckData) => void;
  onResumeDraft: () => void;
  onDiscardDraft: () => void;
  onSaveTemplate: (template: WorkoutTemplate) => Promise<void>;
  onDeleteTemplate: (templateId: string) => Promise<void>;
}

export function TodayView({
  templates,
  exercises,
  workoutLogs,
  draft,
  onStartWorkout,
  onResumeDraft,
  onDiscardDraft,
  onSaveTemplate,
  onDeleteTemplate,
}: TodayViewProps) {
  const recommendedId = getRecommendedTemplateId(workoutLogs, templates);
  const recommendedTemplate =
    templates.find((t) => t.id === recommendedId) ?? templates[0] ?? null;

  const [previewTemplate, setPreviewTemplate] = useState<WorkoutTemplate | null>(null);
  const [preCheck, setPreCheck] = useState<PreCheckData>({
    mealAt515: true,
    energyLevel: 4,
    morningWeightKg: null,
  });
  const [weightInput, setWeightInput] = useState('');

  // Template editor state
  const [editingTemplate, setEditingTemplate] = useState<WorkoutTemplate | null>(null);
  const [tplName, setTplName] = useState('');
  const [tplItems, setTplItems] = useState<TemplateItem[]>([]);
  const [savingTpl, setSavingTpl] = useState(false);

  const exerciseMap = new Map(exercises.map((e) => [e.id, e]));
  const lastLog = workoutLogs[0] ?? null;

  function openPreview(tpl: WorkoutTemplate) {
    setPreviewTemplate(tpl);
  }

  function handleStart() {
    if (!previewTemplate) return;
    const parsedWeight = parseFloat(weightInput.replace(',', '.'));
    onStartWorkout(previewTemplate, {
      mealAt515: preCheck.mealAt515,
      energyLevel: preCheck.energyLevel,
      morningWeightKg:
        !Number.isNaN(parsedWeight) && parsedWeight > 0 ? parsedWeight : null,
    });
    setPreviewTemplate(null);
  }

  function openCreateTemplate() {
    const firstEx = exercises[0];
    setEditingTemplate({
      id: `tpl_${Date.now()}`,
      name: '',
      sortOrder: templates.length,
      items: firstEx
        ? [{ exerciseId: firstEx.id, targetSets: 3, targetValue: 12, restSeconds: 75 }]
        : [],
    });
    setTplName('');
    setTplItems(
      firstEx
        ? [{ exerciseId: firstEx.id, targetSets: 3, targetValue: 12, restSeconds: 75 }]
        : []
    );
  }

  function openEditTemplate(tpl: WorkoutTemplate) {
    setEditingTemplate(tpl);
    setTplName(tpl.name);
    setTplItems(tpl.items.map((item) => ({ ...item })));
  }

  function moveItem(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= tplItems.length) return;
    setTplItems((prev) => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[target];
      next[target] = temp;
      return next;
    });
  }

  function addItem() {
    const unused = exercises.find(
      (e) => !tplItems.some((item) => item.exerciseId === e.id)
    );
    const chosen = unused ?? exercises[0];
    if (!chosen) return;
    setTplItems((prev) => [
      ...prev,
      {
        exerciseId: chosen.id,
        targetSets: 3,
        targetValue: chosen.trackingMode === 'seconds' ? 15 : 12,
        restSeconds: 75,
      },
    ]);
  }

  async function saveTemplateChanges(e: React.FormEvent) {
    e.preventDefault();
    if (!editingTemplate || !tplName.trim() || tplItems.length === 0) return;
    setSavingTpl(true);
    try {
      await onSaveTemplate({
        id: editingTemplate.id,
        name: tplName.trim(),
        sortOrder: editingTemplate.sortOrder,
        items: tplItems,
      });
      setEditingTemplate(null);
    } finally {
      setSavingTpl(false);
    }
  }

  return (
    <div className="space-y-5 pb-24">
      {/* Unfinished draft recovery banner */}
      {draft && (
        <Card className="border-amber-500/40 bg-amber-500/10">
          <CardContent className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                  Nedovršeni trening u tijeku
                </p>
                <p className="mt-1 text-base font-bold text-zinc-50">
                  {draft.templateName}
                </p>
                <p className="text-xs text-zinc-400">
                  Spremljeno lokalno — nastavi bez gubitka serija
                </p>
              </div>
              <RotateCcw className="h-5 w-5 shrink-0 text-amber-400" />
            </div>
            <div className="mt-3 flex gap-2">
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

      {/* Rotating PPL Recommendation Banner */}
      {recommendedTemplate && (
        <Card className="border-emerald-500/35 bg-gradient-to-br from-emerald-950/60 via-zinc-900 to-zinc-900">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <Badge variant="default" className="gap-1">
                <Sparkles className="h-3 w-3" />
                Preporuka za danas
              </Badge>
              {lastLog && (
                <span className="text-[11px] text-zinc-400">
                  Zadnji: {formatCroatianDate(lastLog.completedAt)}
                </span>
              )}
            </div>
            <CardTitle className="pt-2 text-xl text-zinc-50">
              {recommendedTemplate.name}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-xs text-zinc-300">
              {recommendedTemplate.items.length} vježbi · rotacija Push → Pull → Legs A → Push → Pull → Legs B
            </p>
            <Button
              size="lg"
              className="w-full"
              onClick={() => openPreview(recommendedTemplate)}
            >
              <Play className="h-4 w-4 fill-current" />
              Pregledaj i kreni
            </Button>
          </CardContent>
        </Card>
      )}

      {/* All Templates List */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-400">
            Svi predlošci treninga
          </h2>
          <Button size="sm" variant="outline" onClick={openCreateTemplate}>
            <Plus className="h-4 w-4" />
            Novi predložak
          </Button>
        </div>

        <div className="space-y-2.5">
          {templates.map((tpl) => {
            const isRecommended = tpl.id === recommendedTemplate?.id;
            return (
              <Card
                key={tpl.id}
                className={
                  isRecommended ? 'border-emerald-500/30 bg-zinc-900' : 'bg-zinc-900/75'
                }
              >
                <div className="flex items-center justify-between gap-2 p-4">
                  <button
                    type="button"
                    onClick={() => openPreview(tpl)}
                    className="flex flex-1 items-center justify-between text-left"
                  >
                    <div className="min-w-0 pr-2">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-base font-semibold text-zinc-100">
                          {tpl.name}
                        </p>
                      </div>
                      <p className="mt-0.5 text-xs text-zinc-400">
                        {tpl.items.length} vježbi
                      </p>
                    </div>
                    <ChevronRight className="h-5 w-5 shrink-0 text-zinc-500" />
                  </button>

                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Uredi ${tpl.name}`}
                    onClick={() => openEditTemplate(tpl)}
                  >
                    <Edit3 className="h-4 w-4" />
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Preview + Pre-Check Sheet */}
      <Dialog
        open={Boolean(previewTemplate)}
        onOpenChange={(open) => {
          if (!open) setPreviewTemplate(null);
        }}
      >
        <DialogContent sheet>
          {previewTemplate && (
            <>
              <DialogHeader>
                <DialogTitle>{previewTemplate.name}</DialogTitle>
                <DialogDescription>
                  Brza provjera prije početka i popis vježbi.
                </DialogDescription>
              </DialogHeader>

              <div className="mt-4 space-y-4">
                {/* Inline Pre-Check */}
                <div className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-950/70 p-3.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                    Pre-Check prije treninga
                  </p>

                  {/* Obrok u 5:15 */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-zinc-200">Obrok u 5:15</span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setPreCheck((prev) => ({ ...prev, mealAt515: true }))
                        }
                        className={`min-h-[40px] min-w-[58px] rounded-xl border px-3 text-sm font-semibold ${
                          preCheck.mealAt515 === true
                            ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                            : 'border-zinc-700 bg-zinc-900 text-zinc-400'
                        }`}
                      >
                        Da
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setPreCheck((prev) => ({ ...prev, mealAt515: false }))
                        }
                        className={`min-h-[40px] min-w-[58px] rounded-xl border px-3 text-sm font-semibold ${
                          preCheck.mealAt515 === false
                            ? 'border-amber-500 bg-amber-500/20 text-amber-300'
                            : 'border-zinc-700 bg-zinc-900 text-zinc-400'
                        }`}
                      >
                        Ne
                      </button>
                    </div>
                  </div>

                  {/* Energija 1-5 */}
                  <div className="space-y-1.5">
                    <span className="text-sm font-medium text-zinc-200">Energija (1–5)</span>
                    <div className="grid grid-cols-5 gap-2">
                      {[1, 2, 3, 4, 5].map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() =>
                            setPreCheck((prev) => ({ ...prev, energyLevel: lvl }))
                          }
                          className={`min-h-[44px] rounded-xl border text-base font-bold ${
                            preCheck.energyLevel === lvl
                              ? 'border-emerald-500 bg-emerald-500 text-zinc-950'
                              : 'border-zinc-700 bg-zinc-900 text-zinc-300'
                          }`}
                        >
                          {lvl}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Jutarnja težina (kg) */}
                  <div className="space-y-1.5">
                    <Label htmlFor="morning-weight">Jutarnja težina (kg) — opcionalno</Label>
                    <Input
                      id="morning-weight"
                      type="number"
                      inputMode="decimal"
                      step="0.1"
                      placeholder="npr. 82.5"
                      value={weightInput}
                      onChange={(e) => setWeightInput(e.target.value)}
                    />
                  </div>
                </div>

                {/* Exercise preview list */}
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    Vježbe ({previewTemplate.items.length})
                  </p>
                  <div className="max-h-48 space-y-1.5 overflow-y-auto pr-1">
                    {previewTemplate.items.map((item, idx) => {
                      const ex = exerciseMap.get(item.exerciseId);
                      const unit = ex ? TRACKING_UNIT_LABELS[ex.trackingMode] : 'pon.';
                      return (
                        <div
                          key={`${item.exerciseId}-${idx}`}
                          className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950/60 px-3 py-2 text-xs"
                        >
                          <span className="font-medium text-zinc-200">
                            {idx + 1}. {ex?.name ?? item.exerciseId}
                          </span>
                          <span className="shrink-0 text-zinc-400">
                            {item.targetSets} × {item.targetValue} {unit}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <Button size="lg" className="w-full" onClick={handleStart}>
                  <Play className="h-4 w-4 fill-current" />
                  Kreni s treningom
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Create / Edit Template Dialog */}
      <Dialog
        open={Boolean(editingTemplate)}
        onOpenChange={(open) => {
          if (!open) setEditingTemplate(null);
        }}
      >
        <DialogContent sheet>
          <DialogHeader>
            <DialogTitle>
              {templates.some((t) => t.id === editingTemplate?.id)
                ? 'Uredi predložak'
                : 'Novi predložak'}
            </DialogTitle>
            <DialogDescription>
              Dodaj, ukloni ili promijeni redoslijed vježbi.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={saveTemplateChanges} className="mt-4 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="tpl-name">Naziv predloška</Label>
              <Input
                id="tpl-name"
                required
                placeholder="npr. Push (Prsa i ramena)"
                value={tplName}
                onChange={(e) => setTplName(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Vježbe u predlošku</Label>
                <Button type="button" size="sm" variant="outline" onClick={addItem}>
                  <Plus className="h-3.5 w-3.5" />
                  Dodaj vježbu
                </Button>
              </div>

              <div className="space-y-2">
                {tplItems.map((item, idx) => {
                  const ex = exerciseMap.get(item.exerciseId);
                  return (
                    <div
                      key={idx}
                      className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-950 p-3"
                    >
                      <div className="flex items-center gap-2">
                        <select
                          aria-label="Odaberi vježbu"
                          value={item.exerciseId}
                          onChange={(e) => {
                            const val = e.target.value;
                            setTplItems((prev) =>
                              prev.map((it, i) =>
                                i === idx ? { ...it, exerciseId: val } : it
                              )
                            );
                          }}
                          className="min-h-[40px] flex-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 text-base text-zinc-100"
                        >
                          {exercises.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.name}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          aria-label="Pomakni gore"
                          onClick={() => moveItem(idx, -1)}
                          disabled={idx === 0}
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-300 disabled:opacity-30"
                        >
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          aria-label="Pomakni dolje"
                          onClick={() => moveItem(idx, 1)}
                          disabled={idx === tplItems.length - 1}
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-300 disabled:opacity-30"
                        >
                          <ArrowDown className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          aria-label="Ukloni vježbu"
                          onClick={() =>
                            setTplItems((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-red-900/50 bg-red-950/30 text-red-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-xs">
                        <div>
                          <span className="text-zinc-400">Serije</span>
                          <input
                            type="number"
                            min={1}
                            max={10}
                            value={item.targetSets}
                            onChange={(e) => {
                              const v = Math.max(1, Number(e.target.value) || 1);
                              setTplItems((prev) =>
                                prev.map((it, i) =>
                                  i === idx ? { ...it, targetSets: v } : it
                                )
                              );
                            }}
                            className="mt-1 h-10 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2 text-center text-base text-zinc-100"
                          />
                        </div>
                        <div>
                          <span className="text-zinc-400">
                            Cilj ({ex?.trackingMode === 'seconds' ? 'sek.' : 'pon.'})
                          </span>
                          <input
                            type="number"
                            min={1}
                            max={300}
                            value={item.targetValue}
                            onChange={(e) => {
                              const v = Math.max(1, Number(e.target.value) || 1);
                              setTplItems((prev) =>
                                prev.map((it, i) =>
                                  i === idx ? { ...it, targetValue: v } : it
                                )
                              );
                            }}
                            className="mt-1 h-10 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2 text-center text-base text-zinc-100"
                          />
                        </div>
                        <div>
                          <span className="text-zinc-400">Odmor (sek.)</span>
                          <input
                            type="number"
                            min={15}
                            max={300}
                            step={15}
                            value={item.restSeconds}
                            onChange={(e) => {
                              const v = Math.max(15, Number(e.target.value) || 60);
                              setTplItems((prev) =>
                                prev.map((it, i) =>
                                  i === idx ? { ...it, restSeconds: v } : it
                                )
                              );
                            }}
                            className="mt-1 h-10 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2 text-center text-base text-zinc-100"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex gap-2">
              {editingTemplate &&
                templates.some((t) => t.id === editingTemplate.id) && (
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={async () => {
                      await onDeleteTemplate(editingTemplate.id);
                      setEditingTemplate(null);
                    }}
                  >
                    Obriši
                  </Button>
                )}
              <Button type="submit" className="flex-1" disabled={savingTpl}>
                {savingTpl ? 'Spremanje...' : 'Spremi predložak'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
