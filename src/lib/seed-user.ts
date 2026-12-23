import { count, eq } from 'drizzle-orm';
import { db, exercises, templates } from '@/db';
import { SEED_EXERCISES, SEED_TEMPLATES } from '@/db/seed';

/**
 * Idempotently seeds the 25 Croatian exercises and 4 rotating PPL templates
 * for a newly created user if their exercises table is currently empty.
 */
export async function ensureUserSeeded(userId: string): Promise<{ seeded: boolean }> {
  const [existing] = await db
    .select({ value: count() })
    .from(exercises)
    .where(eq(exercises.userId, userId));

  if ((existing?.value ?? 0) > 0) {
    return { seeded: false };
  }

  await db.transaction(async (tx) => {
    await tx
      .insert(exercises)
      .values(
        SEED_EXERCISES.map((ex) => ({
          id: ex.id,
          userId,
          name: ex.name,
          muscleGroup: ex.muscleGroup,
          equipmentType: ex.equipmentType,
          trackingMode: ex.trackingMode,
          loadStep: ex.loadStep,
          defaultLoad: ex.defaultLoad,
          setupNote: ex.setupNote ?? null,
          breathingCue: ex.breathingCue,
          status: ex.status,
          substituteIds: ex.substituteIds,
        }))
      )
      .onConflictDoNothing();

    await tx
      .insert(templates)
      .values(
        SEED_TEMPLATES.map((tpl, index) => ({
          id: tpl.id,
          userId,
          name: tpl.name,
          sortOrder: index,
          items: tpl.items,
        }))
      )
      .onConflictDoNothing();
  });

  return { seeded: true };
}
