'use server';

import { and, desc, eq, gte, inArray, or } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { db, exercises, stretchLogs, symptomLogs, templates, workoutLogs, workoutSets } from '@/db';
import { createClient } from '@/lib/supabase/server';
import type {
  Exercise,
  PostCheck,
  StretchLog,
  SymptomLog,
  WorkoutLog,
  WorkoutSetLog,
  WorkoutTemplate,
} from '@/types';

async function requireUserId(): Promise<string> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    throw new Error('Korisnik nije prijavljen.');
  }
  return user.id;
}

export interface SaveWorkoutInput {
  templateId: string;
  templateName: string;
  startedAt: string;
  completedAt: string;
  durationSeconds: number;
  mealAt515: boolean | null;
  energyLevel: number | null;
  morningWeightKg: number | null;
  postCheck: PostCheck;
  note: string | null;
  sets: WorkoutSetLog[];
  symptoms: Omit<SymptomLog, 'workoutLogId'>[];
}

export async function saveWorkoutAction(
  input: SaveWorkoutInput
): Promise<{ id: string; flaggedExerciseIds: string[] }> {
  const userId = await requireUserId();

  const { createdId, flaggedExerciseIds } = await db.transaction(async (tx) => {
    const [insertedLog] = await tx
      .insert(workoutLogs)
      .values({
        userId,
        templateId: input.templateId,
        templateName: input.templateName,
        startedAt: new Date(input.startedAt),
        completedAt: new Date(input.completedAt),
        durationSeconds: Math.max(0, Math.round(input.durationSeconds)),
        mealAt515: input.mealAt515,
        energyLevel: input.energyLevel,
        morningWeightKg: input.morningWeightKg,
        postCheck: input.postCheck,
        note: input.note?.trim() || null,
      })
      .returning({ id: workoutLogs.id });

    if (input.sets.length > 0) {
      await tx.insert(workoutSets).values(
        input.sets.map((s) => ({
          userId,
          workoutLogId: insertedLog.id,
          exerciseId: s.exerciseId,
          setNumber: s.setNumber,
          equipmentType: s.equipmentType,
          trackingMode: s.trackingMode,
          loadValue: s.equipmentType === 'bodyweight' ? null : s.loadValue,
          value: s.value,
          completed: s.completed,
        }))
      );
    }

    if (input.symptoms.length > 0) {
      await tx.insert(symptomLogs).values(
        input.symptoms.map((sym) => ({
          userId,
          workoutLogId: insertedLog.id,
          exerciseId: sym.exerciseId,
          createdAt: new Date(sym.createdAt),
          type: sym.type,
          severity: sym.severity,
        }))
      );
    }

    // Safety Engine: evaluate every exercise that had a symptom logged in this workout
    const symptomExerciseIds = Array.from(
      new Set(input.symptoms.map((sym) => sym.exerciseId))
    );
    const flagged: string[] = [];

    if (symptomExerciseIds.length > 0) {
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

      for (const exId of symptomExerciseIds) {
        const severeSymptoms = await tx
          .select({
            workoutLogId: symptomLogs.workoutLogId,
            createdAt: symptomLogs.createdAt,
          })
          .from(symptomLogs)
          .where(
            and(
              eq(symptomLogs.userId, userId),
              eq(symptomLogs.exerciseId, exId),
              gte(symptomLogs.severity, 2)
            )
          );

        const severeWorkoutIds = new Set(severeSymptoms.map((s) => s.workoutLogId));
        if (severeWorkoutIds.size < 2) continue;

        // Check 1: 2+ distinct workouts within the last 30 days
        const recentSevereWorkoutIds = new Set(
          severeSymptoms
            .filter((s) => s.createdAt >= thirtyDaysAgo)
            .map((s) => s.workoutLogId)
        );
        let shouldFlag = recentSevereWorkoutIds.size >= 2;

        // Check 2: at least 2 of its last 3 completed workouts
        if (!shouldFlag) {
          const [setLogRows, symLogRows] = await Promise.all([
            tx
              .selectDistinct({ workoutLogId: workoutSets.workoutLogId })
              .from(workoutSets)
              .where(
                and(eq(workoutSets.userId, userId), eq(workoutSets.exerciseId, exId))
              ),
            tx
              .selectDistinct({ workoutLogId: symptomLogs.workoutLogId })
              .from(symptomLogs)
              .where(
                and(eq(symptomLogs.userId, userId), eq(symptomLogs.exerciseId, exId))
              ),
          ]);

          const performedIds = Array.from(
            new Set([
              ...setLogRows.map((r) => r.workoutLogId),
              ...symLogRows.map((r) => r.workoutLogId),
            ])
          );

          if (performedIds.length > 0) {
            const last3Workouts = await tx
              .select({ id: workoutLogs.id })
              .from(workoutLogs)
              .where(
                and(
                  eq(workoutLogs.userId, userId),
                  inArray(workoutLogs.id, performedIds)
                )
              )
              .orderBy(desc(workoutLogs.completedAt))
              .limit(3);

            const severeInLast3 = last3Workouts.filter((w) =>
              severeWorkoutIds.has(w.id)
            ).length;
            if (severeInLast3 >= 2) {
              shouldFlag = true;
            }
          }
        }

        if (shouldFlag) {
          const updated = await tx
            .update(exercises)
            .set({ status: 'caution' })
            .where(
              and(
                eq(exercises.userId, userId),
                eq(exercises.id, exId),
                or(eq(exercises.status, 'approved'), eq(exercises.status, 'caution'))
              )
            )
            .returning({ id: exercises.id });

          if (updated.length > 0) {
            flagged.push(exId);
          }
        }
      }
    }

    return { createdId: insertedLog.id, flaggedExerciseIds: flagged };
  });

  revalidatePath('/');
  return { id: createdId, flaggedExerciseIds };
}

export async function clearExerciseCautionAction(exerciseId: string): Promise<void> {
  const userId = await requireUserId();
  await db
    .update(exercises)
    .set({ status: 'approved' })
    .where(and(eq(exercises.userId, userId), eq(exercises.id, exerciseId)));
  revalidatePath('/');
}

export async function upsertExerciseAction(exercise: Exercise): Promise<void> {
  const userId = await requireUserId();

  await db
    .insert(exercises)
    .values({
      id: exercise.id,
      userId,
      name: exercise.name.trim(),
      muscleGroup: exercise.muscleGroup,
      equipmentType: exercise.equipmentType,
      trackingMode: exercise.trackingMode,
      loadStep: exercise.equipmentType === 'bodyweight' ? 0 : exercise.loadStep,
      defaultLoad: exercise.equipmentType === 'bodyweight' ? null : exercise.defaultLoad,
      setupNote: exercise.setupNote?.trim() || null,
      breathingCue: exercise.breathingCue.trim(),
      status: exercise.status,
      substituteIds: exercise.substituteIds ?? [],
    })
    .onConflictDoUpdate({
      target: [exercises.userId, exercises.id],
      set: {
        name: exercise.name.trim(),
        muscleGroup: exercise.muscleGroup,
        equipmentType: exercise.equipmentType,
        trackingMode: exercise.trackingMode,
        loadStep: exercise.equipmentType === 'bodyweight' ? 0 : exercise.loadStep,
        defaultLoad: exercise.equipmentType === 'bodyweight' ? null : exercise.defaultLoad,
        setupNote: exercise.setupNote?.trim() || null,
        breathingCue: exercise.breathingCue.trim(),
        status: exercise.status,
        substituteIds: exercise.substituteIds ?? [],
      },
    });

  revalidatePath('/');
}

export async function deleteExerciseAction(exerciseId: string): Promise<void> {
  const userId = await requireUserId();
  await db
    .delete(exercises)
    .where(and(eq(exercises.userId, userId), eq(exercises.id, exerciseId)));
  revalidatePath('/');
}

export async function upsertTemplateAction(template: WorkoutTemplate): Promise<void> {
  const userId = await requireUserId();

  await db
    .insert(templates)
    .values({
      id: template.id,
      userId,
      name: template.name.trim(),
      sortOrder: template.sortOrder,
      items: template.items,
    })
    .onConflictDoUpdate({
      target: [templates.userId, templates.id],
      set: {
        name: template.name.trim(),
        sortOrder: template.sortOrder,
        items: template.items,
      },
    });

  revalidatePath('/');
}

export async function deleteTemplateAction(templateId: string): Promise<void> {
  const userId = await requireUserId();
  await db
    .delete(templates)
    .where(and(eq(templates.userId, userId), eq(templates.id, templateId)));
  revalidatePath('/');
}

export interface BackupPayload {
  version: number;
  exportedAt: string;
  exercises: Exercise[];
  templates: WorkoutTemplate[];
  workoutLogs: WorkoutLog[];
}

export async function importBackupAction(payload: BackupPayload): Promise<{
  exercisesCount: number;
  templatesCount: number;
  logsCount: number;
}> {
  const userId = await requireUserId();

  await db.transaction(async (tx) => {
    for (const ex of payload.exercises ?? []) {
      await tx
        .insert(exercises)
        .values({
          id: ex.id,
          userId,
          name: ex.name,
          muscleGroup: ex.muscleGroup,
          equipmentType: ex.equipmentType,
          trackingMode: ex.trackingMode ?? 'reps',
          loadStep: ex.loadStep ?? 1,
          defaultLoad: ex.defaultLoad ?? null,
          setupNote: ex.setupNote ?? null,
          breathingCue: ex.breathingCue,
          status: ex.status ?? 'approved',
          substituteIds: ex.substituteIds ?? [],
        })
        .onConflictDoUpdate({
          target: [exercises.userId, exercises.id],
          set: {
            name: ex.name,
            muscleGroup: ex.muscleGroup,
            equipmentType: ex.equipmentType,
            trackingMode: ex.trackingMode ?? 'reps',
            loadStep: ex.loadStep ?? 1,
            defaultLoad: ex.defaultLoad ?? null,
            setupNote: ex.setupNote ?? null,
            breathingCue: ex.breathingCue,
            status: ex.status ?? 'approved',
            substituteIds: ex.substituteIds ?? [],
          },
        });
    }

    for (const [idx, tpl] of (payload.templates ?? []).entries()) {
      await tx
        .insert(templates)
        .values({
          id: tpl.id,
          userId,
          name: tpl.name,
          sortOrder: tpl.sortOrder ?? idx,
          items: tpl.items ?? [],
        })
        .onConflictDoUpdate({
          target: [templates.userId, templates.id],
          set: {
            name: tpl.name,
            sortOrder: tpl.sortOrder ?? idx,
            items: tpl.items ?? [],
          },
        });
    }

    for (const log of payload.workoutLogs ?? []) {
      const [insertedLog] = await tx
        .insert(workoutLogs)
        .values({
          userId,
          templateId: log.templateId,
          templateName: log.templateName,
          startedAt: new Date(log.startedAt),
          completedAt: new Date(log.completedAt),
          durationSeconds: log.durationSeconds,
          mealAt515: log.mealAt515 ?? null,
          energyLevel: log.energyLevel ?? null,
          morningWeightKg: log.morningWeightKg ?? null,
          postCheck: log.postCheck ?? null,
          note: log.note ?? null,
        })
        .returning({ id: workoutLogs.id });

      if (log.sets?.length) {
        await tx.insert(workoutSets).values(
          log.sets.map((s) => ({
            userId,
            workoutLogId: insertedLog.id,
            exerciseId: s.exerciseId,
            setNumber: s.setNumber,
            equipmentType: s.equipmentType,
            trackingMode: s.trackingMode ?? 'reps',
            loadValue: s.loadValue ?? null,
            value: s.value,
            completed: s.completed,
          }))
        );
      }

      if (log.symptoms?.length) {
        await tx.insert(symptomLogs).values(
          log.symptoms.map((sym) => ({
            userId,
            workoutLogId: insertedLog.id,
            exerciseId: sym.exerciseId,
            createdAt: new Date(sym.createdAt),
            type: sym.type,
            severity: sym.severity,
          }))
        );
      }
    }
  });

  revalidatePath('/');
  return {
    exercisesCount: payload.exercises?.length ?? 0,
    templatesCount: payload.templates?.length ?? 0,
    logsCount: payload.workoutLogs?.length ?? 0,
  };
}

export async function saveStretchLogAction(durationSeconds: number): Promise<StretchLog> {
  const userId = await requireUserId();
  const [inserted] = await db
    .insert(stretchLogs)
    .values({
      userId,
      completedAt: new Date(),
      durationSeconds: Math.max(1, Math.round(durationSeconds)),
    })
    .returning();

  revalidatePath('/');
  return {
    id: inserted.id,
    completedAt: inserted.completedAt.toISOString(),
    durationSeconds: inserted.durationSeconds,
  };
}

export async function signOutAction(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect('/login');
}
