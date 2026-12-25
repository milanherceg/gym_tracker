'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { EquipmentType } from '@/types';

const ITEM_WIDTH = 64;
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

interface ScrollSnapChangeEvent extends Event {
  snapTargetInline?: Element | null;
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
  const inputRef = useRef<HTMLInputElement | null>(null);
  const scrollTimerRef = useRef<number | null>(null);
  const ignoreScrollRef = useRef(false);
  const ignoreTimerRef = useRef<number | null>(null);
  const onChangeRef = useRef(onChange);
  const optionsRef = useRef(options);
  const effectiveValueRef = useRef(effectiveValue);

  onChangeRef.current = onChange;
  optionsRef.current = options;
  effectiveValueRef.current = effectiveValue;

  const activeIndex = Math.max(
    0,
    options.findIndex((opt) => opt === effectiveValue)
  );

  const [visualIndex, setVisualIndex] = useState(activeIndex);
  const [editing, setEditing] = useState(false);
  const [draftText, setDraftText] = useState('');

  const unitLabel =
    equipmentType === 'machine'
      ? 'Oznaka'
      : equipmentType === 'dumbbell'
        ? 'kg po ruci'
        : 'kg';

  useEffect(() => {
    setVisualIndex(activeIndex);
  }, [activeIndex]);

  // Sync scroll position when effectiveValue changes externally or after mount/edit
  useEffect(() => {
    if (editing) return;
    const container = scrollRef.current;
    if (!container) return;
    const targetLeft = activeIndex * ITEM_WIDTH;
    if (Math.abs(container.scrollLeft - targetLeft) < 2) return;

    ignoreScrollRef.current = true;
    container.scrollLeft = targetLeft;
    if (ignoreTimerRef.current) window.clearTimeout(ignoreTimerRef.current);
    ignoreTimerRef.current = window.setTimeout(() => {
      ignoreScrollRef.current = false;
    }, 120);
  }, [activeIndex, editing]);

  // Native scrollsnapchange listener when supported (Modern Web Guidance)
  useEffect(() => {
    const container = scrollRef.current;
    if (!container || editing) return;
    if (!('onscrollsnapchange' in HTMLElement.prototype)) return;

    const handleSnapChange = (event: Event) => {
      if (ignoreScrollRef.current) return;
      const target = (event as ScrollSnapChangeEvent).snapTargetInline;
      if (!(target instanceof HTMLElement)) return;
      const idxRaw = target.dataset.optionIndex;
      if (idxRaw === undefined) return;
      const idx = Number.parseInt(idxRaw, 10);
      if (Number.isNaN(idx)) return;
      const nextVal = optionsRef.current[idx];
      if (nextVal !== undefined) {
        setVisualIndex(idx);
        if (nextVal !== effectiveValueRef.current) {
          onChangeRef.current(nextVal);
        }
      }
    };

    container.addEventListener('scrollsnapchange', handleSnapChange);
    return () => {
      container.removeEventListener('scrollsnapchange', handleSnapChange);
    };
  }, [editing]);

  useEffect(() => {
    return () => {
      if (scrollTimerRef.current) window.clearTimeout(scrollTimerRef.current);
      if (ignoreTimerRef.current) window.clearTimeout(ignoreTimerRef.current);
    };
  }, []);

  function handleScroll() {
    const container = scrollRef.current;
    if (!container) return;

    const idx = Math.max(
      0,
      Math.min(options.length - 1, Math.round(container.scrollLeft / ITEM_WIDTH))
    );
    setVisualIndex(idx);

    if (ignoreScrollRef.current) return;
    if ('onscrollsnapchange' in HTMLElement.prototype) return;

    if (scrollTimerRef.current) window.clearTimeout(scrollTimerRef.current);
    scrollTimerRef.current = window.setTimeout(() => {
      const current = scrollRef.current;
      if (!current) return;
      const settledIdx = Math.max(
        0,
        Math.min(optionsRef.current.length - 1, Math.round(current.scrollLeft / ITEM_WIDTH))
      );
      const nextVal = optionsRef.current[settledIdx];
      if (nextVal !== undefined && nextVal !== effectiveValueRef.current) {
        onChangeRef.current(nextVal);
      }
    }, 85);
  }

  function handleItemClick(opt: number, idx: number) {
    if (idx === activeIndex && idx === visualIndex) {
      setDraftText(formatNumber(effectiveValue));
      setEditing(true);
      window.requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
      return;
    }

    const container = scrollRef.current;
    if (container) {
      ignoreScrollRef.current = true;
      setVisualIndex(idx);
      container.scrollTo({ left: idx * ITEM_WIDTH, behavior: 'smooth' });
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
    <div className="w-full space-y-1.5">
      <div className="flex items-center justify-between px-1">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
          Kilaža
        </span>
        <span className="text-[11px] font-medium text-zinc-500">{unitLabel}</span>
      </div>

      <div className="relative h-14 w-full overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0c0c0f]">
        {/* Centered emerald highlight pill */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 z-10 h-10 w-16 -translate-x-1/2 -translate-y-1/2 rounded-xl border border-emerald-500/45 bg-emerald-500/15 shadow-[0_0_16px_rgba(16,185,129,0.16)]"
        />
        {/* Bottom center tick indicator */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-1/2 z-20 h-1.5 w-0.5 -translate-x-1/2 rounded-full bg-emerald-400"
        />

        {/* Left & right fade masks */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 z-20 w-12 bg-gradient-to-r from-[#0c0c0f] via-[#0c0c0f]/80 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 z-20 w-12 bg-gradient-to-l from-[#0c0c0f] via-[#0c0c0f]/80 to-transparent"
        />

        {editing ? (
          <div className="relative z-30 flex h-full items-center justify-center px-3">
            <input
              ref={inputRef}
              type="number"
              inputMode="decimal"
              step="any"
              aria-label={`Unesi opterećenje (${unitLabel})`}
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              onBlur={commitCustomEdit}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitCustomEdit();
                if (e.key === 'Escape') setEditing(false);
              }}
              className="h-10 w-24 rounded-xl border border-emerald-500/60 bg-zinc-900 px-2 text-center text-base font-bold tabular-nums text-white focus:outline-none"
            />
          </div>
        ) : (
          <div
            ref={scrollRef}
            onScroll={handleScroll}
            role="listbox"
            aria-orientation="horizontal"
            aria-label={`Odaberi opterećenje (${unitLabel})`}
            tabIndex={0}
            className="no-scrollbar relative flex h-full w-full snap-x snap-mandatory items-center overflow-x-scroll overscroll-x-contain focus:outline-none"
          >
            <div
              className="shrink-0"
              style={{ width: 'calc(50% - 32px)' }}
              aria-hidden="true"
            />
            {options.map((opt, idx) => {
              const isSelected = idx === visualIndex;
              return (
                <button
                  key={opt}
                  type="button"
                  role="option"
                  data-option-index={idx}
                  aria-selected={idx === activeIndex}
                  onClick={() => handleItemClick(opt, idx)}
                  className="relative flex h-full w-16 shrink-0 snap-center flex-col items-center justify-center gap-0.5 tabular-nums transition-colors"
                >
                  <span
                    className={`leading-none transition-all ${
                      isSelected
                        ? 'text-lg font-extrabold text-white'
                        : 'text-sm font-medium text-zinc-500'
                    }`}
                  >
                    {formatNumber(opt)}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`h-1.5 w-px rounded-full transition-colors ${
                      isSelected ? 'bg-emerald-400/70' : 'bg-white/15'
                    }`}
                  />
                </button>
              );
            })}
            <div
              className="shrink-0"
              style={{ width: 'calc(50% - 32px)' }}
              aria-hidden="true"
            />
          </div>
        )}
      </div>
    </div>
  );
}
