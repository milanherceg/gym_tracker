import type { WorkoutLog, WorkoutTemplate } from '@/types';

const PPL_IDS = ['tpl_push', 'tpl_pull', 'tpl_legs_a', 'tpl_legs_b'] as const;

/**
 * Rotating PPL recommendation:
 * tpl_push -> tpl_pull -> tpl_legs_a -> tpl_push -> tpl_pull -> tpl_legs_b (repeating)
 */
export function getRecommendedTemplateId(
  logs: Pick<WorkoutLog, 'templateId' | 'completedAt'>[],
  templates: WorkoutTemplate[]
): string {
  const availableIds = new Set(templates.map((t) => t.id));
  const sorted = [...logs].sort(
    (a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime()
  );

  const lastPpl = sorted.find((log) =>
    (PPL_IDS as readonly string[]).includes(log.templateId)
  );

  if (!lastPpl) {
    return availableIds.has('tpl_push') ? 'tpl_push' : (templates[0]?.id ?? 'tpl_push');
  }

  if (lastPpl.templateId === 'tpl_push') {
    return availableIds.has('tpl_pull') ? 'tpl_pull' : (templates[0]?.id ?? 'tpl_pull');
  }

  if (lastPpl.templateId === 'tpl_pull') {
    const lastLegs = sorted.find(
      (log) => log.templateId === 'tpl_legs_a' || log.templateId === 'tpl_legs_b'
    );
    const nextLegs = lastLegs?.templateId === 'tpl_legs_a' ? 'tpl_legs_b' : 'tpl_legs_a';
    return availableIds.has(nextLegs) ? nextLegs : (templates[0]?.id ?? nextLegs);
  }

  // After tpl_legs_a or tpl_legs_b -> back to tpl_push
  return availableIds.has('tpl_push') ? 'tpl_push' : (templates[0]?.id ?? 'tpl_push');
}
