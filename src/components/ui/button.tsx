import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-2xl text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 disabled:pointer-events-none disabled:opacity-50 active:scale-[0.97]',
  {
    variants: {
      variant: {
        default: 'bg-emerald-500 text-zinc-950 shadow-sm shadow-emerald-950/40 hover:bg-emerald-400',
        destructive: 'bg-red-600 text-white hover:bg-red-500',
        outline: 'border border-white/[0.1] bg-zinc-900/75 text-zinc-100 backdrop-blur-md hover:bg-zinc-800/90',
        secondary: 'bg-zinc-800/85 text-zinc-100 hover:bg-zinc-700',
        ghost: 'text-zinc-300 hover:bg-white/[0.06] hover:text-zinc-50',
        amber: 'bg-amber-500/15 text-amber-300 border border-amber-500/40 hover:bg-amber-500/25',
      },
      size: {
        default: 'min-h-[44px] px-4 py-2.5',
        sm: 'min-h-[38px] rounded-xl px-3 text-xs',
        lg: 'min-h-[52px] rounded-2xl px-6 text-base font-bold',
        icon: 'h-11 w-11 rounded-2xl',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';

export { Button, buttonVariants };
