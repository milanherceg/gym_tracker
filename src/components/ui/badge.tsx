import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.12em] transition-colors',
  {
    variants: {
      variant: {
        default: 'border-[#D4FF00]/40 bg-[#D4FF00]/12 text-[#D4FF00]',
        secondary: 'border-white/[0.12] bg-[#111114] text-zinc-300',
        warning: 'border-amber-500/35 bg-amber-500/15 text-amber-300',
        destructive: 'border-red-500/35 bg-red-500/15 text-red-300',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
