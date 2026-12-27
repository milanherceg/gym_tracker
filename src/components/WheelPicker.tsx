'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { EquipmentType } from '@/types';

const ITEM_WIDTH = 64;

interface WheelPickerProps {
  equipmentType: EquipmentType;
  value: number | null;
  step?: number;
  defaultValue?: number | null;
  unitHint?: string;
  onChange: (next: number) => void;
}

interface ScrollSnapChangeEvent extends Event {
  snapTargetInline?: Element | null;
}

function formatNumber(val: number): string {
  return Number.isInteger(val) ? String(val) : String(Number(val.toFixed(2)));
}

export function WheelPicker({
  equipmentType,
  value,
  step,
  defaultValue,
  unitHint,
  onChange,
}: WheelPickerProps) {
  const effectiveValue =
    value !== null && value > 0
      ? value
      : defaultValue !== null && defaultValue !== undefined && defaultValue > 0
        ? defaultValue
        : 20;

  const resolvedStep =
    equipmentType === 'dumbbell' ? 1 : step !== undefined && step > 0 ? step : 5;

  const options = useMemo(() => {
    const minVal = resolvedStep < 5 ? resolvedStep : 5;
    const maxVal =
      resolvedStep <= 1
        ? Math.max(60, Math.ceil(effectiveValue + 15))
        : resolvedStep <= 2.5
          ? Math.max(100, Math.ceil(effectiveValue + 25))
          : Math.max(150, Math.ceil(effectiveValue / resolvedStep) * resolvedStep + resolvedStep * 4);

    const count = Math.floor((maxVal - minVal) / resolvedStep + 1e-6) + 1;
    const base: number[] = Array.from({ length: count }, (_, idx) =>
      Number((minVal + idx * resolvedStep).toFixed(2))
    );

    const exists = base.some((opt) => Math.abs(opt - effectiveValue) < 0.001);
    if (exists) return base;
    return [...base, Number(effectiveValue.toFixed(2))].sort((a, b) => a - b);
  }, [resolvedStep, effectiveValue]);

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
    options.findIndex((opt) => Math.abs(opt - effectiveValue) < 0.001)
  );

  const [visualIndex, setVisualIndex] = useState(activeIndex);
  const [editing, setEditing] = useState(false);
  const [draftText, setDraftText] = useState('');

  const unitLabel = unitHint ?? (equipmentType === 'dumbbell' ? 'kg po ruci' : 'kg');

  useEffect(() => {
    setVisualIndex(activeIndex);
  }, [activeIndex]);

  // Sync scroll position when effectiveValue or options change externally or after mount/edit
  useEffect(() => {
    if (editing) return;
    const container = scrollRef.current;
    if (!container) return;
    const targetLeft = activeIndex * ITEM_WIDTH;
    const applyScroll = () => {
      if (Math.abs(container.scrollLeft - targetLeft) < 2) return;
      ignoreScrollRef.current = true;
      container.scrollLeft = targetLeft;
      if (ignoreTimerRef.current) window.clearTimeout(ignoreTimerRef.current);
      ignoreTimerRef.current = window.setTimeout(() => {
        ignoreScrollRef.current = false;
      }, 120);
    };
    applyScroll();
    const rafId = window.requestAnimationFrame(applyScroll);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [activeIndex, editing, options]);

  // Native scrollsnapchange listener when supported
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
      <div className="flex items-center justify-between px-0.5">
        <span className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-400">
          Kilaža
        </span>
        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500">
          {unitLabel}
        </span>
      </div>

      <div className="relative h-14 w-full overflow-hidden rounded-xl border border-white/[0.12] bg-black">
        {/* Centered Volt active frame */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 z-10 h-10 w-16 -translate-x-1/2 -translate-y-1/2 rounded-lg border border-[#D4FF00]/60 bg-[#D4FF00]/10"
        />
        {/* Crisp Volt center needles (top & bottom) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-0 z-20 h-2 w-0.5 -translate-x-1/2 bg-[#D4FF00]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-1/2 z-20 h-2 w-0.5 -translate-x-1/2 bg-[#D4FF00]"
        />

        {/* Black edge fade masks */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 z-20 w-12 bg-gradient-to-r from-black via-black/85 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 z-20 w-12 bg-gradient-to-l from-black via-black/85 to-transparent"
        />

        {editing ? (
          <div className="relative z-30 flex h-full items-center justify-center px-3">
            <input
              ref={inputRef}
              type="number"
              inputMode="decimal"
              step="any"
              aria-label={`Unesi kilažu (${unitLabel})`}
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              onBlur={commitCustomEdit}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitCustomEdit();
                if (e.key === 'Escape') setEditing(false);
              }}
              className="h-10 w-24 rounded-lg border border-[#D4FF00] bg-[#0C0C0E] px-2 text-center font-mono text-base font-bold tabular-nums text-[#D4FF00] focus:outline-none"
            />
          </div>
        ) : (
          <div
            ref={scrollRef}
            onScroll={handleScroll}
            role="listbox"
            aria-orientation="horizontal"
            aria-label={`Odaberi kilažu (${unitLabel})`}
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
                  className="relative flex h-full w-16 shrink-0 snap-center flex-col items-center justify-center gap-1 font-mono tabular-nums transition-colors"
                >
                  <span
                    className={`leading-none transition-all ${
                      isSelected
                        ? 'text-xl font-bold text-[#D4FF00]'
                        : 'text-sm font-medium text-zinc-600'
                    }`}
                  >
                    {formatNumber(opt)}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`w-px transition-colors ${
                      isSelected ? 'h-2 bg-[#D4FF00]' : 'h-1.5 bg-white/20'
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
