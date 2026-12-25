'use client';

import { useMemo, useState } from 'react';
import { Edit3, Plus, Search, ShieldCheck, TrendingUp } from 'lucide-react';
import { StatusBadge } from '@/components/StatusBadge';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  EQUIPMENT_LABELS,
  formatLoadDisplay,
  MUSCLE_GROUP_LABELS,
  MUSCLE_GROUPS,
  STATUS_LABELS,
  TRACKING_MODE_LABELS,
} from '@/labels';
import type {
  EquipmentType,
  Exercise,
  ExerciseStatus,
  MuscleGroup,
  TrackingMode,
} from '@/types';

interface ExercisesViewProps {
  exercises: Exercise[];
  onSaveExercise: (exercise: Exercise) => Promise<void>;
  onDeleteExercise: (exerciseId: string) => Promise<void>;
  onOpenProgress: (exercise: Exercise) => void;
}

const STATUS_FILTERS: Array<{ value: 'all' | ExerciseStatus; label: string }> = [
  { value: 'all', label: 'Sve' },
  { value: 'approved', label: STATUS_LABELS.approved },
  { value: 'caution', label: STATUS_LABELS.caution },
  { value: 'paused', label: STATUS_LABELS.paused },
];

export function ExercisesView({
  exercises,
  onSaveExercise,
  onDeleteExercise,
  onOpenProgress,
}: ExercisesViewProps) {
  const [search, setSearch] = useState('');
  const [muscleFilter, setMuscleFilter] = useState<'all' | MuscleGroup>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ExerciseStatus>('all');

  const [editing, setEditing] = useState<Exercise | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return exercises.filter((ex) => {
      if (muscleFilter !== 'all' && ex.muscleGroup !== muscleFilter) return false;
      if (statusFilter !== 'all' && ex.status !== statusFilter) return false;
      if (q && !ex.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [exercises, muscleFilter, statusFilter, search]);

  function openCreate() {
    setIsNew(true);
    setEditing({
      id: `ex_${Date.now()}`,
      name: '',
      muscleGroup: 'chest',
      equipmentType: 'machine',
      trackingMode: 'reps',
      loadStep: 1,
      defaultLoad: 4,
      setupNote: null,
      breathingCue: 'Izdah pri naporu, bez zadržavanja daha',
      status: 'approved',
      substituteIds: [],
    });
  }

  function openEdit(ex: Exercise) {
    setIsNew(false);
    setEditing({ ...ex, substituteIds: [...ex.substituteIds] });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing || !editing.name.trim() || !editing.breathingCue.trim()) return;
    setSaving(true);
    try {
      await onSaveExercise(editing);
      setEditing(null);
    } finally {
      setSaving(false);
    }
  }

  function toggleSubstitute(subId: string) {
    if (!editing) return;
    const exists = editing.substituteIds.includes(subId);
    setEditing({
      ...editing,
      substituteIds: exists
        ? editing.substituteIds.filter((id) => id !== subId)
        : [...editing.substituteIds, subId],
    });
  }

  return (
    <div className="space-y-4 pb-24">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-zinc-50">Katalog vježbi</h2>
          <p className="text-xs text-zinc-400">
            Odobrene vježbe, postavke i sigurne zamjene
          </p>
        </div>
        <Button size="sm" onClick={openCreate}>
          <Plus className="h-4 w-4" />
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

      {/* Status filter pills */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {STATUS_FILTERS.map((sf) => (
          <button
            key={sf.value}
            type="button"
            onClick={() => setStatusFilter(sf.value)}
            className={`min-h-[38px] shrink-0 rounded-full border px-3.5 text-xs font-semibold transition-colors ${
              statusFilter === sf.value
                ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                : 'border-zinc-800 bg-zinc-900 text-zinc-400'
            }`}
          >
            {sf.label}
          </button>
        ))}
      </div>

      {/* Muscle group filter pills */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setMuscleFilter('all')}
          className={`min-h-[36px] shrink-0 rounded-xl border px-3 text-xs font-medium ${
            muscleFilter === 'all'
              ? 'border-zinc-500 bg-zinc-800 text-zinc-50'
              : 'border-zinc-800 bg-zinc-950 text-zinc-400'
          }`}
        >
          Sve grupe
        </button>
        {MUSCLE_GROUPS.map((mg) => (
          <button
            key={mg}
            type="button"
            onClick={() => setMuscleFilter(mg)}
            className={`min-h-[36px] shrink-0 rounded-xl border px-3 text-xs font-medium ${
              muscleFilter === mg
                ? 'border-zinc-500 bg-zinc-800 text-zinc-50'
                : 'border-zinc-800 bg-zinc-950 text-zinc-400'
            }`}
          >
            {MUSCLE_GROUP_LABELS[mg]}
          </button>
        ))}
      </div>

      {/* Exercise Cards */}
      <div className="space-y-2.5">
        {filtered.length === 0 ? (
          <Card>
            <CardContent className="p-6 text-center text-sm text-zinc-400">
              Nema vježbi za odabrani filter.
            </CardContent>
          </Card>
        ) : (
          filtered.map((ex) => {
            const load = formatLoadDisplay(ex.equipmentType, ex.defaultLoad);
            return (
              <Card
                key={ex.id}
                onClick={() => onOpenProgress(ex)}
                className="cursor-pointer transition-all hover:border-zinc-700 active:scale-[0.98]"
              >
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-semibold text-zinc-100">
                          {ex.name}
                        </h3>
                        <StatusBadge status={ex.status} />
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-zinc-400">
                        <Badge variant="secondary">
                          {MUSCLE_GROUP_LABELS[ex.muscleGroup]}
                        </Badge>
                        <span>·</span>
                        <span>{EQUIPMENT_LABELS[ex.equipmentType]}</span>
                        {ex.equipmentType !== 'bodyweight' && (
                          <>
                            <span>·</span>
                            <span className="tabular-nums text-zinc-300">
                              {load.primary}
                              {load.secondary ? ` (${load.secondary})` : ''}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={`Napredak ${ex.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenProgress(ex);
                        }}
                      >
                        <TrendingUp className="h-4 w-4 text-emerald-400" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={`Uredi ${ex.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          openEdit(ex);
                        }}
                      >
                        <Edit3 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>

                  <div className="mt-2.5 flex items-start gap-2 rounded-xl bg-zinc-950/70 px-3 py-2 text-xs text-emerald-300/90">
                    <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    <span>{ex.breathingCue}</span>
                  </div>
                </CardContent>
              </Card>
            );
          })
        )}
      </div>

      {/* Create / Edit Exercise Sheet */}
      <Dialog
        open={Boolean(editing)}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
      >
        <DialogContent sheet>
          <DialogHeader>
            <DialogTitle>{isNew ? 'Nova vježba' : 'Uredi vježbu'}</DialogTitle>
            <DialogDescription>
              Postavi opremu, način praćenja, sigurnosne upute i zamjene.
            </DialogDescription>
          </DialogHeader>

          {editing && (
            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="ex-name">Naziv vježbe</Label>
                <Input
                  id="ex-name"
                  required
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="ex-muscle">Mišićna grupa</Label>
                  <select
                    id="ex-muscle"
                    value={editing.muscleGroup}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        muscleGroup: e.target.value as MuscleGroup,
                      })
                    }
                    className="min-h-[44px] w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-base text-zinc-100"
                  >
                    {MUSCLE_GROUPS.map((mg) => (
                      <option key={mg} value={mg}>
                        {MUSCLE_GROUP_LABELS[mg]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="ex-status">Status</Label>
                  <select
                    id="ex-status"
                    value={editing.status}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        status: e.target.value as ExerciseStatus,
                      })
                    }
                    className="min-h-[44px] w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-base text-zinc-100"
                  >
                    <option value="approved">{STATUS_LABELS.approved}</option>
                    <option value="caution">{STATUS_LABELS.caution}</option>
                    <option value="paused">{STATUS_LABELS.paused}</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="ex-equipment">Oprema</Label>
                  <select
                    id="ex-equipment"
                    value={editing.equipmentType}
                    onChange={(e) => {
                      const eqType = e.target.value as EquipmentType;
                      setEditing({
                        ...editing,
                        equipmentType: eqType,
                        loadStep:
                          eqType === 'bodyweight'
                            ? 0
                            : eqType === 'barbell'
                              ? 2.5
                              : 1,
                        defaultLoad: eqType === 'bodyweight' ? null : (editing.defaultLoad ?? 4),
                      });
                    }}
                    className="min-h-[44px] w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-base text-zinc-100"
                  >
                    {(Object.keys(EQUIPMENT_LABELS) as EquipmentType[]).map((eq) => (
                      <option key={eq} value={eq}>
                        {EQUIPMENT_LABELS[eq]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="ex-tracking">Način praćenja</Label>
                  <select
                    id="ex-tracking"
                    value={editing.trackingMode}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        trackingMode: e.target.value as TrackingMode,
                      })
                    }
                    className="min-h-[44px] w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-base text-zinc-100"
                  >
                    <option value="reps">{TRACKING_MODE_LABELS.reps}</option>
                    <option value="seconds">{TRACKING_MODE_LABELS.seconds}</option>
                  </select>
                </div>
              </div>

              {editing.equipmentType !== 'bodyweight' && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="ex-default-load">
                      Početno opterećenje ({editing.equipmentType === 'machine' ? 'oznaka' : 'kg'})
                    </Label>
                    <Input
                      id="ex-default-load"
                      type="number"
                      step="any"
                      value={editing.defaultLoad ?? ''}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          defaultLoad:
                            e.target.value === '' ? null : parseFloat(e.target.value),
                        })
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ex-load-step">Korak promjene</Label>
                    <Input
                      id="ex-load-step"
                      type="number"
                      step="any"
                      value={editing.loadStep}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          loadStep: parseFloat(e.target.value) || 1,
                        })
                      }
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="ex-breathing">Uputa za disanje (obavezno)</Label>
                <Input
                  id="ex-breathing"
                  required
                  value={editing.breathingCue}
                  onChange={(e) =>
                    setEditing({ ...editing, breathingCue: e.target.value })
                  }
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ex-setup">Napomena za postavljanje (opcionalno)</Label>
                <Textarea
                  id="ex-setup"
                  value={editing.setupNote ?? ''}
                  onChange={(e) =>
                    setEditing({ ...editing, setupNote: e.target.value || null })
                  }
                />
              </div>

              {/* Linked Substitutes */}
              <div className="space-y-1.5">
                <Label>Sigurne zamjenske vježbe</Label>
                <div className="max-h-36 space-y-1 overflow-y-auto rounded-xl border border-zinc-800 bg-zinc-950 p-2">
                  {exercises
                    .filter((other) => other.id !== editing.id)
                    .map((other) => {
                      const checked = editing.substituteIds.includes(other.id);
                      return (
                        <button
                          key={other.id}
                          type="button"
                          onClick={() => toggleSubstitute(other.id)}
                          className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs ${
                            checked
                              ? 'bg-emerald-500/20 text-emerald-200'
                              : 'text-zinc-300 hover:bg-zinc-900'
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
                {!isNew && (
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={async () => {
                      await onDeleteExercise(editing.id);
                      setEditing(null);
                    }}
                  >
                    Obriši
                  </Button>
                )}
                <Button type="submit" className="flex-1" disabled={saving}>
                  {saving ? 'Spremanje...' : 'Spremi vježbu'}
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
