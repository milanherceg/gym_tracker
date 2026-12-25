import { redirect } from 'next/navigation';
import { GymTrackerApp } from '@/components/GymTrackerApp';
import { loadUserAppData } from '@/lib/data';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const data = await loadUserAppData(user.id);

  return (
    <GymTrackerApp
      userId={user.id}
      userEmail={user.email ?? 'Korisnik'}
      initialExercises={data.exercises}
      initialTemplates={data.templates}
      initialWorkoutLogs={data.workoutLogs}
      initialStretchLogs={data.stretchLogs}
    />
  );
}
