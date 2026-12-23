'use client';

import { Badge } from '@/components/ui/badge';
import { STATUS_BADGE_LABELS } from '@/labels';
import type { ExerciseStatus } from '@/types';

export function StatusBadge({ status }: { status: ExerciseStatus }) {
  const variant =
    status === 'approved'
      ? 'default'
      : status === 'caution'
        ? 'warning'
        : 'destructive';

  return <Badge variant={variant}>{STATUS_BADGE_LABELS[status]}</Badge>;
}
