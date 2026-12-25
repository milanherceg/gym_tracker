'use client';

import { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { formatLoadDisplay } from '@/labels';
import type { EquipmentType } from '@/types';

interface LoadStepperProps {
  equipmentType: EquipmentType;
  value: number | null;
  step: number;
  onChange: (next: number) => void;
}

export function LoadStepper({ equipmentType, value, step, onChange }: LoadStepperProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  if (equipmentType === 'bodyweight') {
    return null;
  }

  const effectiveStep = equipmentType === 'machine' ? 1 : step > 0 ? step : 2.5;
  const current = value ?? 0;
  const display = formatLoadDisplay(equipmentType, current);

  function adjust(delta: number) {
    const next = Math.max(0, Number((current + delta).toFixed(2)));
    onChange(next);
  }

  function startEditing() {
    setDraft(String(current));
    setEditing(true);
  }

  function commitEdit() {
    const parsed = parseFloat(draft.replace(',', '.'));
    if (!Number.isNaN(parsed) && parsed >= 0) {
      onChange(Number(parsed.toFixed(2)));
    }
    setEditing(false);
  }

  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => adjust(-effectiveStep)}
        aria-label="Smanji opterećenje"
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-800 text-zinc-200 active:scale-95 active:bg-zinc-700"
      >
        <Minus className="h-4 w-4" />
      </button>

      {editing ? (
        <input
          type="number"
          inputMode="decimal"
          step="any"
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commitEdit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitEdit();
          }}
          className="h-11 w-24 rounded-xl border border-emerald-500 bg-zinc-950 px-2 text-center text-base font-bold tabular-nums text-zinc-50 focus:outline-none"
        />
      ) : (
        <button
          type="button"
          onClick={startEditing}
          className="flex min-h-[44px] min-w-[88px] flex-col items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-center transition-transform active:scale-[0.98] active:bg-zinc-900"
        >
          <span className="text-sm font-bold leading-tight tabular-nums text-zinc-50">
            {display.primary}
          </span>
          {display.secondary && (
            <span className="text-[10px] leading-tight text-zinc-400">
              {display.secondary}
            </span>
          )}
        </button>
      )}

      <button
        type="button"
        onClick={() => adjust(effectiveStep)}
        aria-label="Povećaj opterećenje"
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-800 text-zinc-200 active:scale-95 active:bg-zinc-700"
      >
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}
