'use client';

import { useMemo, useState } from 'react';
import { ArrowRight, Check, ChevronLeft, Flame } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getWarmupForTemplate } from '@/data/warmups';
import { blurActiveElement } from '@/lib/utils';
import type { WorkoutTemplate } from '@/types';

interface WarmupViewProps {
  template: WorkoutTemplate;
  onStartWorkout: () => Promise<void> | void;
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
  const [starting, setStarting] = useState(false);

  async function handleStart() {
    if (starting) return;
    blurActiveElement();
    setStarting(true);
    try {
      await onStartWorkout();
    } finally {
      setStarting(false);
    }
  }

  function toggleItem(id: string) {
    blurActiveElement();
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

  return (
    <div className="fixed inset-0 z-20 flex justify-center overflow-hidden bg-black">
      <div className="flex h-full w-full max-w-md flex-col overflow-hidden bg-black">
        {/* Safe-Area Header */}
        <header
          className="shrink-0 border-b border-white/[0.12] bg-black/95 px-4 pb-2.5 backdrop-blur-xl"
          style={{ paddingTop: 'calc(env(safe-area-inset-top) + 8px)' }}
        >
          {/* Segmented Progress Bar */}
          <div className="mb-2 flex gap-1" aria-hidden="true">
            {items.map((item) => {
              const done = completedIds.has(item.id);
              return (
                <span
                  key={item.id}
                  className={`h-1 flex-1 rounded-[1px] transition-colors ${
                    done ? 'bg-[#D4FF00] volt-segment-glow' : 'bg-white/[0.12]'
                  }`}
                />
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={() => {
                blurActiveElement();
                onCancel();
              }}
              aria-label="Natrag"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/[0.12] bg-[#0C0C0E] text-zinc-300 transition-transform duration-100 hover:text-white active:scale-[0.97]"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>

            <div className="flex min-w-0 flex-1 flex-col items-center text-center">
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#D4FF00]">
                <Flame className="h-3 w-3" />
                Zagrijavanje
              </span>
              <h1 className="w-full truncate font-display text-2xl font-extrabold uppercase leading-tight tracking-tight text-white">
                {template.name}
              </h1>
            </div>

            <div className="flex h-10 min-w-[52px] shrink-0 items-center justify-center rounded-xl border border-white/[0.12] bg-[#0C0C0E] px-2.5 font-mono text-xs font-bold tabular-nums text-white">
              {String(doneCount).padStart(2, '0')}/{String(items.length).padStart(2, '0')}
            </div>
          </div>
        </header>

        {/* Warm-up items */}
        <main className="min-h-0 flex-1 space-y-2.5 overflow-y-auto overscroll-contain px-4 py-3">
          <p className="px-0.5 font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500">
            Kratko zagrijavanje (3–5 min) prije treninga
          </p>

          {items.map((item, idx) => {
            const isDone = completedIds.has(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => toggleItem(item.id)}
                className={`flex w-full items-start gap-3.5 rounded-xl border p-4 text-left transition-transform duration-100 active:scale-[0.97] ${
                  isDone
                    ? 'border-[#D4FF00]/45 bg-[#0C0C0E]'
                    : 'border-white/[0.12] bg-[#0C0C0E] hover:border-white/25'
                }`}
              >
                <div
                  className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border font-mono text-xs font-bold tabular-nums transition-colors ${
                    isDone
                      ? 'border-[#D4FF00] bg-[#D4FF00] text-black'
                      : 'border-white/[0.12] bg-black text-zinc-300'
                  }`}
                >
                  {isDone ? (
                    <Check className="h-4.5 w-4.5 stroke-[3]" />
                  ) : (
                    String(idx + 1).padStart(2, '0')
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-1.5">
                  <p
                    className={`text-base font-semibold leading-snug tracking-tight ${
                      isDone ? 'text-zinc-500 line-through' : 'text-white'
                    }`}
                  >
                    {item.name}
                  </p>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center rounded-md border border-white/[0.12] bg-black px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.1em] text-zinc-400">
                      {item.equipmentTag}
                    </span>
                    <span className="inline-flex items-center rounded-md border border-[#D4FF00]/35 bg-[#D4FF00]/10 px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums text-[#D4FF00]">
                      {item.target}
                    </span>
                  </div>

                  <p className="text-xs leading-relaxed text-zinc-400">{item.cue}</p>
                </div>
              </button>
            );
          })}
        </main>

        {/* Bottom Action Dock */}
        <div
          className="w-full shrink-0 border-t border-white/[0.12] bg-black/95 px-4 pt-2.5 backdrop-blur-xl"
          style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 12px)' }}
        >
          <div className="flex flex-col gap-1.5">
            <Button
              size="lg"
              className="w-full"
              disabled={starting}
              onClick={handleStart}
            >
              <span>Kreni na glavni trening</span>
              <ArrowRight className="h-5 w-5 stroke-[2.5]" />
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={starting}
              className="w-full font-mono text-[11px] uppercase tracking-[0.12em] text-zinc-500 hover:text-white"
              onClick={handleStart}
            >
              Preskoči zagrijavanje
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
