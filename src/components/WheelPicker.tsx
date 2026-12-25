'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { EquipmentType } from '@/types';

const ITEM_HEIGHT = 40;
const MIN_VALUE = 5;
const MAX_VALUE = 150;
const STEP = 5;

const BASE_VALUES: number[] = Array.from(
  { length: (MAX_VALUE - MIN_VALUE) / STEP + 1 },
  (_, idx) => MIN_VALUE + idx * STEP
);

interface WheelPickerProps {
  equipmentType: EquipmentType;
  value: number | null;
  onChange: (next: number) => void;
}

function formatNumber(val: number): string {
  return Number.isInteger(val) ? String(val) : String(Number(val.toFixed(2)));
}

export function WheelPicker({ equipmentType, value, onChange }: WheelPickerProps) {
  const effectiveValue = value !== null && value > 0 ? value : 20;

  const options = useMemo(() => {
    if (BASE_VALUES.includes(effectiveValue)) return BASE_VALUES;
    return [...BASE_VALUES, effectiveValue].sort((a, b) => a - b);
  }, [effectiveValue]);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const scrollTimerRef = useRef<number | null>(null);
  const ignoreScrollRef = useRef(false);
  const ignoreTimerRef = useRef<number | null>(null);

  const [editing, setEditing] = useState(false);
  const [draftText, setDraftText] = useState('');

  const unitLabel =
    equipmentType === 'machine'
      ? 'Oznaka'
      : equipmentType === 'dumbbell'
        ? 'kg po ruci'
        : 'kg';

  const activeIndex = Math.max(
    0,
    options.findIndex((opt) => opt === effectiveValue)
  );

  // Sync scroll position when effectiveValue changes externally or after mount/edit
  useEffect(() => {
    if (editing) return;
    const container = scrollRef.current;
    if (!container) return;
    const targetTop = activeIndex * ITEM_HEIGHT;
    if (Math.abs(container.scrollTop - targetTop) < 2) return;

    ignoreScrollRef.current = true;
    container.scrollTop = targetTop;
    if (ignoreTimerRef.current) window.clearTimeout(ignoreTimerRef.current);
    ignoreTimerRef.current = window.setTimeout(() => {
      ignoreScrollRef.current = false;
    }, 120);
  }, [activeIndex, editing]);

  useEffect(() => {
    return () => {
      if (scrollTimerRef.current) window.clearTimeout(scrollTimerRef.current);
      if (ignoreTimerRef.current) window.clearTimeout(ignoreTimerRef.current);
    };
  }, []);

  function handleScroll() {
    if (ignoreScrollRef.current) return;
    if (scrollTimerRef.current) window.clearTimeout(scrollTimerRef.current);
    scrollTimerRef.current = window.setTimeout(() => {
      const container = scrollRef.current;
      if (!container) return;
      const idx = Math.max(
        0,
        Math.min(options.length - 1, Math.round(container.scrollTop / ITEM_HEIGHT))
      );
      const nextVal = options[idx];
      if (nextVal !== undefined && nextVal !== effectiveValue) {
        onChange(nextVal);
      }
    }, 90);
  }

  function handleItemClick(opt: number, idx: number) {
    if (idx === activeIndex) {
      setDraftText(formatNumber(effectiveValue));
      setEditing(true);
      return;
    }
    const container = scrollRef.current;
    if (container) {
      ignoreScrollRef.current = true;
      container.scrollTo({ top: idx * ITEM_HEIGHT, behavior: 'smooth' });
      if (ignoreTimerRef.current) window.clearTimeout(ignoreTimerRef.current);
      ignoreTimerRef.current = window.setTimeout(() => {
        ignoreScrollRef.current = false;
      }, 280);
    }
    onChange(opt);
  }

  function commitCustomEdit() {
    const parsed = parseFloat(draftText.replace(',', '.'));
    if (!Number.isNaN(parsed) && parsed > 0) {
      onChange(Number(parsed.toFixed(2)));
    }
    setEditing(false);
  }

  if (equipmentType === 'bodyweight') {
    return null;
  }

  return (
    <div className="flex flex-col items-center">
      <div className="relative h-[120px] w-[116px] overflow-hidden rounded-2xl border border-white/[0.08] bg-zinc-950/90">
        {/* Centered emerald highlight band */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-1.5 top-1/2 z-10 h-10 -translate-y-1/2 rounded-xl border-y border-emerald-500/35 bg-emerald-500/10"
        />

        {/* Top & bottom fade masks */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-20 h-9 bg-gradient-to-b from-zinc-950 via-zinc-950/70 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-9 bg-gradient-to-t from-zinc-950 via-zinc-950/70 to-transparent"
        />

        {editing ? (
          <div className="relative z-30 flex h-full items-center justify-center px-2">
            <input
              type="number"
              inputMode="decimal"
              step="any"
              autoFocus
              aria-label={`Unesi opterećenje (${unitLabel})`}
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              onBlur={commitCustomEdit}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitCustomEdit();
                if (e.key === 'Escape') setEditing(false);
              }}
              className="h-10 w-full rounded-xl border border-emerald-500/60 bg-zinc-900 px-2 text-center text-base font-bold tabular-nums text-zinc-50 focus:outline-none"
            />
          </div>
        ) : (
          <div
            ref={scrollRef}
            onScroll={handleScroll}
            role="listbox"
            aria-label={`Odaberi opterećenje (${unitLabel})`}
            className="no-scrollbar relative h-full snap-y snap-mandatory overflow-y-scroll overscroll-contain"
          >
            <div className="h-10 shrink-0" aria-hidden="true" />
            {options.map((opt, idx) => {
              const isSelected = idx === activeIndex;
              return (
                <button
                  key={opt}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => handleItemClick(opt, idx)}
                  className={`flex h-10 w-full snap-center items-center justify-center tabular-nums transition-all ${
                    isSelected
                      ? 'text-xl font-bold text-zinc-50'
                      : 'text-sm font-medium text-zinc-500'
                  }`}
                >
                  {formatNumber(opt)}
                </button>
              );
            })}
            <div className="h-10 shrink-0" aria-hidden="true" />
          </div>
        )}
      </div>

      <span className="mt-1.5 text-[11px] font-medium tracking-wide text-zinc-400">
        {unitLabel}
      </span>
    </div>
  );
}
