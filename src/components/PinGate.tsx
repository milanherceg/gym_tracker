'use client';

import { useEffect, useState } from 'react';
import { Delete, Lock, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

const PIN_KEY_PREFIX = 'sg_pin_v1_';

export function getStoredPin(userId: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(`${PIN_KEY_PREFIX}${userId}`);
  } catch {
    return null;
  }
}

export function setStoredPin(userId: string, pin: string | null) {
  if (typeof window === 'undefined') return;
  try {
    if (pin) {
      window.localStorage.setItem(`${PIN_KEY_PREFIX}${userId}`, pin);
    } else {
      window.localStorage.removeItem(`${PIN_KEY_PREFIX}${userId}`);
    }
  } catch {
    // Ignore storage errors
  }
}

interface PinLockScreenProps {
  expectedPin: string;
  onUnlock: () => void;
  onSignOut: () => void;
}

export function PinLockScreen({ expectedPin, onUnlock, onSignOut }: PinLockScreenProps) {
  const [digits, setDigits] = useState('');
  const [error, setError] = useState(false);

  useEffect(() => {
    if (digits.length === 4) {
      if (digits === expectedPin) {
        onUnlock();
      } else {
        setError(true);
        const timer = setTimeout(() => {
          setDigits('');
          setError(false);
        }, 500);
        return () => clearTimeout(timer);
      }
    }
  }, [digits, expectedPin, onUnlock]);

  function pressDigit(d: string) {
    if (digits.length < 4) {
      setError(false);
      setDigits((prev) => prev + d);
    }
  }

  function backspace() {
    setDigits((prev) => prev.slice(0, -1));
  }

  return (
    <div
      className="fixed inset-0 z-50 mx-auto flex max-w-md flex-col items-center justify-between bg-black px-6"
      style={{
        paddingTop: 'calc(env(safe-area-inset-top, 0px) + 32px)',
        paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 32px)',
      }}
    >
      <div className="flex flex-col items-center text-center">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-xl border border-[#D4FF00]/40 bg-[#0C0C0E]">
          <Lock className="h-6 w-6 text-[#D4FF00]" />
        </div>
        <h2 className="font-display text-3xl font-extrabold uppercase tracking-tight text-white">
          Otključaj aplikaciju
        </h2>
        <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.14em] text-zinc-400">
          Unesi 4-znamenkasti PIN
        </p>

        <div className="mt-6 flex gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className={`h-3.5 w-3.5 rounded-[3px] border transition-colors ${
                error
                  ? 'border-red-500 bg-red-500'
                  : i < digits.length
                    ? 'border-[#D4FF00] bg-[#D4FF00] volt-segment-glow'
                    : 'border-white/20 bg-[#0C0C0E]'
              }`}
            />
          ))}
        </div>
        {error && (
          <p className="mt-3 text-xs font-medium text-red-400">Pogrešan PIN. Pokušaj ponovno.</p>
        )}
      </div>

      <div className="grid w-full max-w-[280px] grid-cols-3 gap-3">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((num) => (
          <button
            key={num}
            type="button"
            onClick={() => pressDigit(num)}
            className="flex h-16 items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-900 text-2xl font-semibold text-zinc-50 active:scale-95 active:bg-zinc-800"
          >
            {num}
          </button>
        ))}
        <div />
        <button
          type="button"
          onClick={() => pressDigit('0')}
          className="flex h-16 items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-900 text-2xl font-semibold text-zinc-50 active:scale-95 active:bg-zinc-800"
        >
          0
        </button>
        <button
          type="button"
          onClick={backspace}
          aria-label="Obriši znamenku"
          className="flex h-16 items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-900 text-zinc-400 active:scale-95 active:bg-zinc-800"
        >
          <Delete className="h-6 w-6" />
        </button>
      </div>

      <button
        type="button"
        onClick={onSignOut}
        className="min-h-[44px] px-4 text-xs font-medium text-zinc-400 hover:text-zinc-200"
      >
        Zaboravljen PIN? Odjavi se
      </button>
    </div>
  );
}

interface PinSettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  hasPin: boolean;
  onSavePin: (pin: string | null) => void;
}

export function PinSettingsDialog({
  open,
  onOpenChange,
  hasPin,
  onSavePin,
}: PinSettingsDialogProps) {
  const [pinInput, setPinInput] = useState('');
  const [error, setError] = useState<string | null>(null);

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d{4}$/.test(pinInput)) {
      setError('PIN mora sadržavati točno 4 znamenke.');
      return;
    }
    onSavePin(pinInput);
    setPinInput('');
    setError(null);
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent sheet onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#D4FF00]" />
            Brzo zaključavanje PIN-om
          </DialogTitle>
          <DialogDescription>
            Opcionalni 4-znamenkasti PIN za brzo otključavanje na ovom uređaju.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSave} className="mt-4 space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="pin-input" className="text-xs font-medium text-zinc-300">
              {hasPin ? 'Novi 4-znamenkasti PIN' : 'Postavi 4-znamenkasti PIN'}
            </label>
            <input
              id="pin-input"
              type="password"
              inputMode="numeric"
              pattern="\d{4}"
              maxLength={4}
              placeholder="••••"
              value={pinInput}
              onChange={(e) => {
                setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4));
                setError(null);
              }}
              className="flex min-h-[48px] w-full rounded-xl border border-white/[0.12] bg-black px-4 text-center font-mono text-2xl tracking-[0.6em] text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4FF00]"
            />
          </div>

          {error && <p className="text-xs text-red-400">{error}</p>}

          <div className="flex flex-col gap-2">
            <Button type="submit" className="w-full">
              Spremi PIN
            </Button>
            {hasPin && (
              <Button
                type="button"
                variant="outline"
                className="w-full text-red-300 hover:text-red-200"
                onClick={() => {
                  onSavePin(null);
                  setPinInput('');
                  onOpenChange(false);
                }}
              >
                Ukloni PIN
              </Button>
            )}
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
