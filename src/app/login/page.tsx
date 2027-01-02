'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Dumbbell, Loader2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);

    try {
      const supabase = createClient();
      if (mode === 'login') {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInError) {
          setError('Neispravan e-mail ili lozinka. Pokušaj ponovno.');
          return;
        }
        router.push('/');
        router.refresh();
      } else {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        });
        if (signUpError) {
          setError(signUpError.message || 'Registracija nije uspjela.');
          return;
        }
        if (data.session) {
          router.push('/');
          router.refresh();
        } else {
          setInfo('Račun je stvoren! Provjeri e-mail za potvrdu prije prijave.');
          setMode('login');
        }
      }
    } catch {
      setError('Greška pri povezivanju. Provjeri internetsku vezu.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main
      className="flex min-h-dvh flex-col justify-center bg-black px-5"
      style={{
        paddingTop: 'calc(env(safe-area-inset-top, 0px) + 40px)',
        paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 40px)',
      }}
    >
      <div className="mb-8 flex flex-col items-center text-center">
        <div className="relative mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-[#D4FF00]/45 bg-[#0C0C0E]">
          <Dumbbell className="h-8 w-8 -rotate-45 text-[#D4FF00]" />
        </div>
        <h1 className="font-display text-5xl font-extrabold uppercase tracking-tight text-white">
          GYM
        </h1>
        <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-500">
          Osobni dnevnik treninga
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{mode === 'login' ? 'Prijava' : 'Novi račun'}</CardTitle>
          <CardDescription>
            {mode === 'login'
              ? 'Prijavi se za pristup svom dnevniku treninga.'
              : 'Kreiraj osobni račun — tvoje vježbe će se automatski učitati.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email">E-mail adresa</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                required
                placeholder="ime@primjer.hr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password">Lozinka</Label>
              <Input
                id="password"
                type="password"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                required
                minLength={6}
                placeholder="Najmanje 6 znakova"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            {error && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
                {error}
              </div>
            )}

            {info && (
              <div className="rounded-xl border border-[#D4FF00]/40 bg-[#D4FF00]/10 px-3.5 py-2.5 text-xs text-[#D4FF00]">
                {info}
              </div>
            )}

            <Button type="submit" size="lg" className="w-full" disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Učitavanje...
                </>
              ) : mode === 'login' ? (
                'Prijavi se'
              ) : (
                'Kreiraj račun'
              )}
            </Button>
          </form>

          <div className="mt-4 text-center">
            <button
              type="button"
              onClick={() => {
                setMode(mode === 'login' ? 'register' : 'login');
                setError(null);
                setInfo(null);
              }}
              className="min-h-[44px] px-3 text-xs font-medium text-zinc-400 underline-offset-4 hover:text-zinc-200 hover:underline"
            >
              {mode === 'login'
                ? 'Nemaš račun? Registriraj se'
                : 'Već imaš račun? Prijavi se'}
            </button>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
