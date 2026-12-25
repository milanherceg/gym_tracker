'use client';

import { useMemo, useState } from 'react';
import { Check, ChevronLeft, Flame, Play } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getWarmupForTemplate } from '@/data/warmups';
import type { WorkoutTemplate } from '@/types';

interface WarmupViewProps {
  template: WorkoutTemplate;
  onStartWorkout: () => void;
  onCancel: () => void;
}

export function WarmupView({
  template,
  onStartWorkout,
  onCancel,
}: WarmupViewProps) {
  const items = useMemo(
    () => getWarmupForTemplate(template.id, template.name),
    [template.id, template.name]
  );

  const [completedIds, setCompletedIds] = useState<Set<string>>(() => new Set());

  function toggleItem(id: string) {
    setCompletedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  const doneCount = completedIds.size;
  const progressPct = items.length > 0 ? Math.round((doneCount / items.length) * 100) : 0;

  return (
    <div className="min-h-dvh bg-black pb-36">
      {/* Fixed Safe-Area Header */}
      <header
        className="fixed top-0 left-1/2 z-40 w-full max-w-md -translate-x-1/2 border-b border-white/[0.08] bg-black/85 px-5 pb-3 backdrop-blur-2xl"
        style={{ paddingTop: 'calc(env(safe-area-inset-top) + 10px)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onCancel}
            aria-label="Natrag"
            className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-white/[0.08] bg-zinc-900/75 text-zinc-300 transition-all hover:text-zinc-50 active:scale-[0.97]"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          <div className="flex min-w-0 flex-1 flex-col items-center text-center">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
              <Flame className="h-3.5 w-3.5" />
              Zagrijavanje
            </span>
            <h1 className="w-full truncate text-base font-bold tracking-tight text-zinc-50">
              {template.name}
            </h1>
          </div>

          <div className="flex h-10 min-w-[44px] items-center justify-center rounded-2xl border border-white/[0.08] bg-zinc-900/75 px-2.5 text-xs font-bold tabular-nums text-zinc-200">
            {doneCount}/{items.length}
          </div>
        </div>

        {/* Slim progress bar */}
        <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-white/[0.06]">
          <div
            className="h-full rounded-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </header>

      {/* Warm-up cards */}
      <main
        className="space-y-3 px-5"
        style={{ paddingTop: 'calc(env(safe-area-inset-top) + 94px)' }}
      >
        <p className="px-1 text-xs text-zinc-400">
          Kratko zagrijavanje (3–5 min) prilagođeno današnjem treningu.
        </p>

        {items.map((item, idx) => {
          const isDone = completedIds.has(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => toggleItem(item.id)}
              className={`flex w-full items-start gap-3.5 rounded-[28px] border p-4 text-left shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] transition-all active:scale-[0.97] ${
                isDone
                  ? 'border-emerald-500/35 bg-emerald-950/25'
                  : 'border-white/[0.09] bg-[#141417] hover:border-white/[0.15]'
              }`}
            >
              <div
                className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border transition-all ${
                  isDone
                    ? 'border-emerald-400 bg-emerald-500 text-zinc-950'
                    : 'border-white/[0.1] bg-zinc-950/80 text-sm font-bold tabular-nums text-zinc-300'
                }`}
              >
                {isDone ? <Check className="h-5 w-5 stroke-[2.5]" /> : idx + 1}
              </div>

              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <p
                    className={`text-base font-semibold leading-snug tracking-tight ${
                      isDone ? 'text-emerald-100/80 line-through decoration-emerald-500/50' : 'text-zinc-50'
                    }`}
                  >
                    {item.name}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center rounded-full border border-white/[0.08] bg-white/[0.05] px-2.5 py-0.5 text-[11px] font-medium text-zinc-300">
                    {item.equipmentTag}
                  </span>
                  <span className="inline-flex items-center rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-emerald-300">
                    {item.target}
                  </span>
                </div>

                <p className="text-xs leading-relaxed text-zinc-400">
                  {item.cue}
                </p>
              </div>
            </button>
          );
        })}
      </main>

      {/* Fixed Frosted Bottom Action Dock */}
      <div
        className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-md border-t border-white/10 bg-black/85 px-5 pt-3 backdrop-blur-2xl"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}
      >
        <div className="flex flex-col gap-2">
          <Button size="lg" className="w-full" onClick={onStartWorkout}>
            <Play className="h-4 w-4 fill-current" />
            Kreni na glavni trening
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="w-full text-zinc-400 hover:text-zinc-200"
            onClick={onStartWorkout}
          >
            Preskoči zagrijavanje
          </Button>
        </div>
      </div>
    </div>
  );
}
