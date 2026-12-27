'use client';

import { useMemo, useState } from 'react';
import {
  closestCenter,
  DndContext,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ChevronRight,
  Edit3,
  GripVertical,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { ExerciseSparkline } from '@/components/ExerciseSparkline';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  EQUIPMENT_LABELS,
  formatLoadDisplay,
  isBilateralSimultaneousExercise,
  MUSCLE_GROUP_LABELS,
  MUSCLE_GROUPS,
  TRACKING_MODE_LABELS,
  TRACKING_UNIT_LABELS,
} from '@/labels';
import type { ExerciseCatalogSummary } from '@/lib/analytics-shared';
import { blurActiveElement } from '@/lib/utils';
import type {
  EquipmentType,
  Exercise,
  MuscleGroup,
  TemplateItem,
  TrackingMode,
  WorkoutTemplate,
} from '@/types';

interface EditableTemplateItem extends TemplateItem {
  uid: string;
}

interface SortableTemplateItemRowProps {
  item: EditableTemplateItem;
  index: number;
  exercises: Exercise[];
  selectedExercise?: Exercise;
  onUpdate: (patch: Partial<TemplateItem>) => void;
  onRemove: () => void;
}

function SortableTemplateItemRow({
  item,
  index,
  exercises,
  selectedExercise,
  onUpdate,
  onRemove,
}: SortableTemplateItemRowProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.uid });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className={`touch-drag-item select-none space-y-2 rounded-2xl border p-3 transition-colors ${
        isDragging
          ? 'relative z-20 touch-none border-[#D4FF00] bg-[#141418] shadow-[0_0_20px_rgba(212,255,0,0.22)]'
          : 'border-white/[0.08] bg-zinc-950/80'
      }`}
    >
      <div className="flex items-center gap-2">
        <div className="flex shrink-0 items-center gap-1 pr-0.5">
          <GripVertical
            aria-hidden="true"
            className={`h-4 w-4 ${isDragging ? 'text-[#D4FF00]' : 'text-zinc-600'}`}
          />
          <span className="w-5 font-mono text-[11px] font-bold tabular-nums text-[#D4FF00]">
            {String(index + 1).padStart(2, '0')}
          </span>
        </div>

        <select
          aria-label="Odaberi vježbu"
          value={item.exerciseId}
          onMouseDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          onChange={(e) => onUpdate({ exerciseId: e.target.value })}
          className="min-h-[40px] flex-1 rounded-xl border border-white/[0.1] bg-zinc-900 px-2.5 text-base text-zinc-100"
        >
          {exercises.map((opt) => (
            <option key={opt.id} value={opt.id}>
              {opt.name}
            </option>
          ))}
        </select>

        <button
          type="button"
          aria-label="Ukloni vježbu"
          onMouseDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          onClick={() => {
            blurActiveElement();
            onRemove();
          }}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-red-900/50 bg-red-950/30 text-red-400"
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
            onMouseDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onChange={(e) =>
              onUpdate({ targetSets: Math.max(1, Number(e.target.value) || 1) })
            }
            className="mt-1 h-10 w-full rounded-xl border border-white/[0.1] bg-zinc-900 px-2 text-center text-base tabular-nums text-zinc-100"
          />
        </div>
        <div>
          <span className="text-zinc-400">
            Cilj ({selectedExercise?.trackingMode === 'seconds' ? 'sek.' : 'pon.'})
          </span>
          <input
            type="number"
            min={1}
            max={300}
            value={item.targetValue}
            onMouseDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onChange={(e) =>
              onUpdate({ targetValue: Math.max(1, Number(e.target.value) || 1) })
            }
            className="mt-1 h-10 w-full rounded-xl border border-white/[0.1] bg-zinc-900 px-2 text-center text-base tabular-nums text-zinc-100"
          />
        </div>
        <div>
          <span className="text-zinc-400">Odmor (s)</span>
          <input
            type="number"
            min={15}
            max={300}
            step={15}
            value={item.restSeconds}
            onMouseDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onChange={(e) =>
              onUpdate({ restSeconds: Math.max(15, Number(e.target.value) || 60) })
            }
            className="mt-1 h-10 w-full rounded-xl border border-white/[0.1] bg-zinc-900 px-2 text-center text-base tabular-nums text-zinc-100"
          />
        </div>
      </div>
    </div>
  );
}

interface ExercisesViewProps {
  exercises: Exercise[];
  templates: WorkoutTemplate[];
  exerciseSummaries: Record<string, ExerciseCatalogSummary>;
  onStartWorkout: (template: WorkoutTemplate) => void;
  onSaveTemplate: (template: WorkoutTemplate) => Promise<void>;
  onDeleteTemplate: (templateId: string) => Promise<void>;
  onSyncSeedTemplates: () => Promise<void>;
  onSaveExercise: (exercise: Exercise) => Promise<void>;
  onDeleteExercise: (exerciseId: string) => Promise<void>;
  onOpenProgress: (exercise: Exercise) => void;
}

type SegmentTab = 'templates' | 'catalog';

export function ExercisesView({
  exercises,
  templates,
  exerciseSummaries,
  onStartWorkout,
  onSaveTemplate,
  onDeleteTemplate,
  onSyncSeedTemplates,
  onSaveExercise,
  onDeleteExercise,
  onOpenProgress,
}: ExercisesViewProps) {
  const [segment, setSegment] = useState<SegmentTab>('templates');

  // Template state
  const [previewTemplate, setPreviewTemplate] = useState<WorkoutTemplate | null>(null);
  const [editingTemplate, setEditingTemplate] = useState<WorkoutTemplate | null>(null);
  const [tplName, setTplName] = useState('');
  const [tplItems, setTplItems] = useState<EditableTemplateItem[]>([]);
  const [savingTpl, setSavingTpl] = useState(false);

  const sensors = useSensors(
    useSensor(TouchSensor, {
      activationConstraint: { delay: 250, tolerance: 6 },
    }),
    useSensor(MouseSensor, {
      activationConstraint: { distance: 6 },
    })
  );
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  // Catalog state
  const [search, setSearch] = useState('');
  const [muscleFilter, setMuscleFilter] = useState<'all' | MuscleGroup>('all');
  const [editingEx, setEditingEx] = useState<Exercise | null>(null);
  const [isNewEx, setIsNewEx] = useState(false);
  const [savingEx, setSavingEx] = useState(false);

  const exerciseMap = useMemo(
    () => new Map(exercises.map((e) => [e.id, e])),
    [exercises]
  );

  const filteredExercises = useMemo(() => {
    const q = search.trim().toLowerCase();
    return exercises.filter((ex) => {
      if (muscleFilter !== 'all' && ex.muscleGroup !== muscleFilter) return false;
      if (q && !ex.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [exercises, muscleFilter, search]);

  // --- Template handlers ---
  function openCreateTemplate() {
    blurActiveElement();
    const firstEx = exercises[0];
    const now = Date.now();
    const items: EditableTemplateItem[] = firstEx
      ? [
          {
            uid: `tpl_item_${now}_0_${firstEx.id}`,
            exerciseId: firstEx.id,
            targetSets: 3,
            targetValue: 12,
            restSeconds: 75,
          },
        ]
      : [];
    setEditingTemplate({
      id: `tpl_${now}`,
      name: '',
      sortOrder: templates.length,
      items: items.map(({ uid: _uid, ...rest }) => rest),
    });
    setTplName('');
    setTplItems(items);
  }

  function openEditTemplate(tpl: WorkoutTemplate) {
    blurActiveElement();
    const now = Date.now();
    setEditingTemplate(tpl);
    setTplName(tpl.name);
    setTplItems(
      tpl.items.map((item, idx) => ({
        ...item,
        uid: `tpl_item_${now}_${idx}_${item.exerciseId}`,
      }))
    );
  }

  function handleReorderTemplateItems(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setTplItems((prev) => {
      const oldIndex = prev.findIndex((it) => it.uid === active.id);
      const newIndex = prev.findIndex((it) => it.uid === over.id);
      if (oldIndex < 0 || newIndex < 0) return prev;
      return arrayMove(prev, oldIndex, newIndex);
    });
  }

  function addItemToTemplate() {
    blurActiveElement();
    const unused = exercises.find(
      (e) => !tplItems.some((item) => item.exerciseId === e.id)
    );
    const chosen = unused ?? exercises[0];
    if (!chosen) return;
    setTplItems((prev) => [
      ...prev,
      {
        uid: `tpl_item_${Date.now()}_${prev.length}_${chosen.id}`,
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
        items: tplItems.map(({ uid: _uid, ...rest }) => rest),
      });
      setEditingTemplate(null);
    } finally {
      setSavingTpl(false);
    }
  }

  async function handleSyncSeed() {
    setSyncing(true);
    setSyncMessage(null);
    try {
      await onSyncSeedTemplates();
      setSyncMessage('Predlošci i vježbe su sinkronizirani (povijest je sačuvana).');
    } catch {
      setSyncMessage('Sinkronizacija nije uspjela. Pokušaj ponovno.');
    } finally {
      setSyncing(false);
    }
  }

  // --- Exercise handlers ---
  function openCreateExercise() {
    setIsNewEx(true);
    setEditingEx({
      id: `ex_${Date.now()}`,
      name: '',
      muscleGroup: 'arms',
      equipmentType: 'machine',
      trackingMode: 'reps',
      loadStep: 5,
      defaultLoad: 20,
      setupNote: null,
      breathingCue: 'Izdah pri naporu, bez zadržavanja daha',
      status: 'approved',
      substituteIds: [],
    });
  }

  function openEditExercise(ex: Exercise) {
    setIsNewEx(false);
    setEditingEx({ ...ex, substituteIds: [...ex.substituteIds] });
  }

  async function handleExerciseSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingEx || !editingEx.name.trim() || !editingEx.breathingCue.trim()) return;
    setSavingEx(true);
    try {
      await onSaveExercise({ ...editingEx, status: 'approved' });
      setEditingEx(null);
    } finally {
      setSavingEx(false);
    }
  }

  function toggleSubstitute(subId: string) {
    if (!editingEx) return;
    const exists = editingEx.substituteIds.includes(subId);
    setEditingEx({
      ...editingEx,
      substituteIds: exists
        ? editingEx.substituteIds.filter((id) => id !== subId)
        : [...editingEx.substituteIds, subId],
    });
  }

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <h2 className="font-display text-4xl font-extrabold uppercase tracking-tight text-white">
        Vježbe
      </h2>

      {/* Sharp Black/White Segmented Toggle */}
      <div
        role="tablist"
        aria-label="Vježbe i predlošci"
        className="grid grid-cols-2 rounded-xl border border-white/[0.12] bg-[#0C0C0E] p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={segment === 'templates'}
          onClick={() => setSegment('templates')}
          className={`min-h-[40px] rounded-lg font-mono text-xs font-bold uppercase tracking-[0.14em] transition-transform duration-100 active:scale-[0.97] ${
            segment === 'templates'
              ? 'bg-white text-black'
              : 'text-zinc-400 hover:text-white'
          }`}
        >
          Predlošci
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={segment === 'catalog'}
          onClick={() => setSegment('catalog')}
          className={`min-h-[40px] rounded-lg font-mono text-xs font-bold uppercase tracking-[0.14em] transition-transform duration-100 active:scale-[0.97] ${
            segment === 'catalog'
              ? 'bg-white text-black'
              : 'text-zinc-400 hover:text-white'
          }`}
        >
          Katalog
        </button>
      </div>

      {/* --- TEMPLATES SEGMENT --- */}
      {segment === 'templates' && (
        <div className="space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-zinc-400">
              Predlošci treninga
            </h3>
            <Button size="sm" onClick={openCreateTemplate}>
              <Plus className="h-3.5 w-3.5" />
              Novi
            </Button>
          </div>

          <div className="space-y-2.5">
            {templates.map((tpl, tplIdx) => {
              const groups = Array.from(
                new Set(
                  tpl.items
                    .map((it) => exerciseMap.get(it.exerciseId)?.muscleGroup)
                    .filter((g): g is MuscleGroup => Boolean(g))
                )
              );

              return (
                <Card key={tpl.id}>
                  <div className="flex items-center justify-between gap-2 p-4">
                    <button
                      type="button"
                      onClick={() => setPreviewTemplate(tpl)}
                      className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left transition-transform duration-100 active:scale-[0.98]"
                    >
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex items-baseline gap-2.5">
                          <span className="font-mono text-[10px] font-bold tabular-nums text-[#D4FF00]">
                            {String(tplIdx + 1).padStart(2, '0')}
                          </span>
                          <p className="truncate font-display text-2xl font-extrabold uppercase leading-none tracking-tight text-white">
                            {tpl.name}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-zinc-400">
                          <span className="tabular-nums text-zinc-300">
                            {tpl.items.length} vježbi
                          </span>
                          {groups.slice(0, 3).map((g) => (
                            <span
                              key={g}
                              className="rounded border border-white/[0.12] bg-black px-2 py-0.5 text-zinc-300"
                            >
                              {MUSCLE_GROUP_LABELS[g]}
                            </span>
                          ))}
                        </div>
                      </div>
                      <ChevronRight className="h-4.5 w-4.5 shrink-0 text-zinc-500" />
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

          {/* One-tap Safe Seed Sync */}
          <Card className="bg-black">
            <CardContent className="space-y-3 p-4">
              <div className="min-w-0">
                <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-white">
                  Sinkronizacija predložaka
                </p>
                <p className="mt-1 text-xs text-zinc-400">
                  Sigurno ažurira vježbe i predloške bez brisanja povijesti.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                disabled={syncing}
                onClick={handleSyncSeed}
                className="w-full"
              >
                {syncing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4 text-[#D4FF00]" />
                )}
                {syncing ? 'Sinkronizacija...' : 'Sinkroniziraj nove predloške'}
              </Button>
              {syncMessage && (
                <p className="text-center font-mono text-[11px] text-[#D4FF00]">
                  {syncMessage}
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* --- CATALOG SEGMENT --- */}
      {segment === 'catalog' && (
        <div className="space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-zinc-400">
              Katalog vježbi
            </h3>
            <Button size="sm" onClick={openCreateExercise}>
              <Plus className="h-3.5 w-3.5" />
              Nova vježba
            </Button>
          </div>

          {/* Search */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <Input
              placeholder="Pretraži vježbe..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-10"
            />
          </div>

          {/* Muscle Group Filter Chips */}
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setMuscleFilter('all')}
              className={`min-h-[34px] shrink-0 rounded-lg border px-3 font-mono text-[10px] font-bold uppercase tracking-[0.12em] transition-transform duration-100 active:scale-[0.97] ${
                muscleFilter === 'all'
                  ? 'border-[#D4FF00] bg-[#D4FF00] text-black'
                  : 'border-white/[0.12] bg-[#0C0C0E] text-zinc-400'
              }`}
            >
              Sve
            </button>
            {MUSCLE_GROUPS.map((mg) => (
              <button
                key={mg}
                type="button"
                onClick={() => setMuscleFilter(mg)}
                className={`min-h-[34px] shrink-0 rounded-lg border px-3 font-mono text-[10px] font-bold uppercase tracking-[0.12em] transition-transform duration-100 active:scale-[0.97] ${
                  muscleFilter === mg
                    ? 'border-[#D4FF00] bg-[#D4FF00] text-black'
                    : 'border-white/[0.12] bg-[#0C0C0E] text-zinc-400'
                }`}
              >
                {MUSCLE_GROUP_LABELS[mg]}
              </button>
            ))}
          </div>

          {/* Exercise Rows */}
          <div className="space-y-2.5">
            {filteredExercises.length === 0 ? (
              <Card>
                <CardContent className="p-6 text-center text-sm text-zinc-400">
                  Nema vježbi za odabrani filter.
                </CardContent>
              </Card>
            ) : (
              filteredExercises.map((ex) => {
                const summary = exerciseSummaries[ex.id];
                const isBilateral = isBilateralSimultaneousExercise(ex);
                const isBodyweight = ex.equipmentType === 'bodyweight';
                const unit = TRACKING_UNIT_LABELS[ex.trackingMode];
                const sessionCount = summary?.sessionCount ?? 0;
                const displayLoad =
                  sessionCount > 0 && summary?.lastLoad !== null
                    ? formatLoadDisplay(ex.equipmentType, summary.lastLoad, {
                        bilateral: isBilateral,
                      })
                    : formatLoadDisplay(ex.equipmentType, ex.defaultLoad, {
                        bilateral: isBilateral,
                      });

                const lastReadout =
                  sessionCount > 0
                    ? isBodyweight
                      ? `${ex.trackingMode === 'seconds' ? summary.lastTotalSeconds : summary.lastTotalReps} ${unit}`
                      : `${displayLoad.primary}${summary.lastReps !== null ? ` × ${summary.lastReps}` : ''}`
                    : isBodyweight
                      ? 'Bez zapisa'
                      : `${displayLoad.primary} (zadano)`;

                return (
                  <Card
                    key={ex.id}
                    onClick={() => {
                      blurActiveElement();
                      onOpenProgress(ex);
                    }}
                    className="cursor-pointer transition-colors hover:border-white/25 active:scale-[0.985]"
                  >
                    <CardContent className="p-3.5">
                      <div className="flex items-center justify-between gap-2.5">
                        <div className="min-w-0 flex-1 space-y-1">
                          <h3 className="truncate text-[15px] font-semibold leading-tight tracking-tight text-white">
                            {ex.name}
                          </h3>
                          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono text-[10px] uppercase tracking-[0.08em] text-zinc-400">
                            <span className="text-zinc-300">
                              {MUSCLE_GROUP_LABELS[ex.muscleGroup]}
                            </span>
                            <span className="text-zinc-600">·</span>
                            <span>
                              {isBilateral ? 'Obje ruke' : EQUIPMENT_LABELS[ex.equipmentType]}
                            </span>
                            <span className="text-zinc-600">·</span>
                            <span className="tabular-nums text-zinc-500">
                              {sessionCount > 0 ? `${sessionCount} tren.` : '0 tren.'}
                            </span>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <div className="flex flex-col items-end">
                            <ExerciseSparkline values={summary?.sparkline ?? []} />
                            <span
                              className={`font-mono text-[10px] font-bold leading-none tabular-nums ${
                                sessionCount > 0 ? 'text-white' : 'text-zinc-500'
                              }`}
                            >
                              {lastReadout}
                            </span>
                          </div>

                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-9 w-9 shrink-0"
                            aria-label={`Uredi ${ex.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              blurActiveElement();
                              openEditExercise(ex);
                            }}
                          >
                            <Edit3 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Template Preview Sheet */}
      <Dialog
        open={Boolean(previewTemplate)}
        onOpenChange={(open) => {
          if (!open) setPreviewTemplate(null);
        }}
      >
        <DialogContent sheet onOpenAutoFocus={(e) => e.preventDefault()}>
          {previewTemplate && (
            <>
              <DialogHeader>
                <DialogTitle>{previewTemplate.name}</DialogTitle>
                <DialogDescription className="tabular-nums">
                  {previewTemplate.items.length} vježbi · Zagrijavanje + Trening
                </DialogDescription>
              </DialogHeader>

              <div className="mt-4 space-y-4">
                <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
                  {previewTemplate.items.map((item, idx) => {
                    const ex = exerciseMap.get(item.exerciseId);
                    const unit = ex ? TRACKING_UNIT_LABELS[ex.trackingMode] : 'pon.';
                    return (
                      <div
                        key={`${item.exerciseId}-${idx}`}
                        className="flex items-center justify-between gap-2 rounded-2xl border border-white/[0.06] bg-zinc-950/70 px-3.5 py-2.5 text-xs"
                      >
                        <span className="truncate font-medium text-zinc-100">
                          <span className="tabular-nums text-zinc-400">{idx + 1}.</span>{' '}
                          {ex?.name ?? item.exerciseId}
                        </span>
                        <span className="shrink-0 tabular-nums text-zinc-400">
                          {item.targetSets} × {item.targetValue} {unit}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <Button
                  size="lg"
                  className="w-full"
                  onClick={() => {
                    const tpl = previewTemplate;
                    setPreviewTemplate(null);
                    onStartWorkout(tpl);
                  }}
                >
                  <Play className="h-4 w-4 fill-current" />
                  Kreni s treningom
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Template Editor Sheet */}
      <Dialog
        open={Boolean(editingTemplate)}
        onOpenChange={(open) => {
          if (!open) setEditingTemplate(null);
        }}
      >
        <DialogContent sheet onOpenAutoFocus={(e) => e.preventDefault()}>
          <DialogHeader>
            <DialogTitle>
              {templates.some((t) => t.id === editingTemplate?.id)
                ? 'Uredi predložak'
                : 'Novi predložak'}
            </DialogTitle>
            <DialogDescription>
              Dodaj, ukloni ili drži prst na vježbi za promjenu redoslijeda.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={saveTemplateChanges} className="mt-4 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="tpl-name">Naziv predloška</Label>
              <Input
                id="tpl-name"
                required
                placeholder="npr. Push (Prsa, ramena, triceps)"
                value={tplName}
                onChange={(e) => setTplName(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Vježbe u predlošku</Label>
                <Button type="button" size="sm" variant="outline" onClick={addItemToTemplate}>
                  <Plus className="h-3.5 w-3.5" />
                  Dodaj vježbu
                </Button>
              </div>

              <div className="space-y-2">
                <DndContext
                  sensors={sensors}
                  collisionDetection={closestCenter}
                  onDragStart={() => {
                    if (
                      typeof navigator !== 'undefined' &&
                      typeof navigator.vibrate === 'function'
                    ) {
                      navigator.vibrate(20);
                    }
                  }}
                  onDragEnd={handleReorderTemplateItems}
                >
                  <SortableContext
                    items={tplItems.map((it) => it.uid)}
                    strategy={verticalListSortingStrategy}
                  >
                    {tplItems.map((item, idx) => (
                      <SortableTemplateItemRow
                        key={item.uid}
                        item={item}
                        index={idx}
                        exercises={exercises}
                        selectedExercise={exerciseMap.get(item.exerciseId)}
                        onUpdate={(patch) =>
                          setTplItems((prev) =>
                            prev.map((it) =>
                              it.uid === item.uid ? { ...it, ...patch } : it
                            )
                          )
                        }
                        onRemove={() =>
                          setTplItems((prev) => prev.filter((it) => it.uid !== item.uid))
                        }
                      />
                    ))}
                  </SortableContext>
                </DndContext>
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

      {/* Create / Edit Exercise Sheet */}
      <Dialog
        open={Boolean(editingEx)}
        onOpenChange={(open) => {
          if (!open) setEditingEx(null);
        }}
      >
        <DialogContent sheet onOpenAutoFocus={(e) => e.preventDefault()}>
          <DialogHeader>
            <DialogTitle>{isNewEx ? 'Nova vježba' : 'Uredi vježbu'}</DialogTitle>
            <DialogDescription>
              Postavi opremu, početno opterećenje, upute i zamjene.
            </DialogDescription>
          </DialogHeader>

          {editingEx && (
            <form onSubmit={handleExerciseSubmit} className="mt-4 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="ex-name">Naziv vježbe</Label>
                <Input
                  id="ex-name"
                  required
                  value={editingEx.name}
                  onChange={(e) => setEditingEx({ ...editingEx, name: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="ex-muscle">Mišićna grupa</Label>
                  <select
                    id="ex-muscle"
                    value={editingEx.muscleGroup}
                    onChange={(e) =>
                      setEditingEx({
                        ...editingEx,
                        muscleGroup: e.target.value as MuscleGroup,
                      })
                    }
                    className="min-h-[44px] w-full rounded-xl border border-white/[0.1] bg-zinc-950 px-3 text-base text-zinc-100"
                  >
                    {MUSCLE_GROUPS.map((mg) => (
                      <option key={mg} value={mg}>
                        {MUSCLE_GROUP_LABELS[mg]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="ex-tracking">Praćenje</Label>
                  <select
                    id="ex-tracking"
                    value={editingEx.trackingMode}
                    onChange={(e) =>
                      setEditingEx({
                        ...editingEx,
                        trackingMode: e.target.value as TrackingMode,
                      })
                    }
                    className="min-h-[44px] w-full rounded-xl border border-white/[0.1] bg-zinc-950 px-3 text-base text-zinc-100"
                  >
                    <option value="reps">{TRACKING_MODE_LABELS.reps}</option>
                    <option value="seconds">{TRACKING_MODE_LABELS.seconds}</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ex-equipment">Oprema</Label>
                <select
                  id="ex-equipment"
                  value={editingEx.equipmentType}
                  onChange={(e) => {
                    const eqType = e.target.value as EquipmentType;
                    setEditingEx({
                      ...editingEx,
                      equipmentType: eqType,
                      loadStep:
                        eqType === 'bodyweight'
                          ? 0
                          : eqType === 'dumbbell'
                            ? 1
                            : editingEx.loadStep > 0 && editingEx.equipmentType !== 'dumbbell'
                              ? editingEx.loadStep
                              : 5,
                      defaultLoad:
                        eqType === 'bodyweight'
                          ? null
                          : eqType === 'dumbbell'
                            ? (editingEx.defaultLoad ?? 8)
                            : (editingEx.defaultLoad ?? 20),
                    });
                  }}
                  className="min-h-[44px] w-full rounded-xl border border-white/[0.1] bg-zinc-950 px-3 text-base text-zinc-100"
                >
                  {(Object.keys(EQUIPMENT_LABELS) as EquipmentType[]).map((eq) => (
                    <option key={eq} value={eq}>
                      {EQUIPMENT_LABELS[eq]}
                    </option>
                  ))}
                </select>
              </div>

              {editingEx.equipmentType !== 'bodyweight' && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="ex-default-load">
                      Početna kilaža (
                      {editingEx.equipmentType === 'dumbbell'
                        ? isBilateralSimultaneousExercise(editingEx)
                          ? 'kg • obje ruke'
                          : 'kg/ruka'
                        : 'kg'}
                      )
                    </Label>
                    <Input
                      id="ex-default-load"
                      type="number"
                      step="any"
                      value={editingEx.defaultLoad ?? ''}
                      onChange={(e) =>
                        setEditingEx({
                          ...editingEx,
                          defaultLoad:
                            e.target.value === '' ? null : parseFloat(e.target.value),
                        })
                      }
                      className="tabular-nums"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ex-load-step">Korak promjene</Label>
                    <Input
                      id="ex-load-step"
                      type="number"
                      step="any"
                      value={editingEx.loadStep}
                      onChange={(e) =>
                        setEditingEx({
                          ...editingEx,
                          loadStep:
                            parseFloat(e.target.value) ||
                            (editingEx.equipmentType === 'dumbbell' ? 1 : 5),
                        })
                      }
                      className="tabular-nums"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="ex-breathing">Uputa za disanje</Label>
                <Input
                  id="ex-breathing"
                  required
                  value={editingEx.breathingCue}
                  onChange={(e) =>
                    setEditingEx({ ...editingEx, breathingCue: e.target.value })
                  }
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ex-setup">Napomena za postavljanje (opcionalno)</Label>
                <Textarea
                  id="ex-setup"
                  value={editingEx.setupNote ?? ''}
                  onChange={(e) =>
                    setEditingEx({ ...editingEx, setupNote: e.target.value || null })
                  }
                />
              </div>

              <div className="space-y-1.5">
                <Label>Zamjenske vježbe</Label>
                <div className="max-h-36 space-y-1 overflow-y-auto rounded-2xl border border-white/[0.08] bg-zinc-950 p-2">
                  {exercises
                    .filter((other) => other.id !== editingEx.id)
                    .map((other) => {
                      const checked = editingEx.substituteIds.includes(other.id);
                      return (
                        <button
                          key={other.id}
                          type="button"
                          onClick={() => toggleSubstitute(other.id)}
                          className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs transition-colors ${
                            checked
                              ? 'bg-[#D4FF00]/15 text-[#D4FF00] font-semibold'
                              : 'text-zinc-300 hover:bg-white/[0.05]'
                          }`}
                        >
                          <span>{other.name}</span>
                          <span className="font-bold">{checked ? '✓' : '+'}</span>
                        </button>
                      );
                    })}
                </div>
              </div>

              <div className="flex gap-2 pt-1">
                {!isNewEx && (
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={async () => {
                      await onDeleteExercise(editingEx.id);
                      setEditingEx(null);
                    }}
                  >
                    Obriši
                  </Button>
                )}
                <Button type="submit" className="flex-1" disabled={savingEx}>
                  {savingEx ? 'Spremanje...' : 'Spremi vježbu'}
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
