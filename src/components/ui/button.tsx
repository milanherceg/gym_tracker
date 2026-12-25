import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-semibold transition-transform duration-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4FF00] disabled:pointer-events-none disabled:opacity-40 active:scale-[0.97]',
  {
    variants: {
      variant: {
        default: 'bg-[#D4FF00] text-black font-bold hover:bg-[#e1ff4d]',
        destructive: 'bg-red-600 text-white hover:bg-red-500',
        outline: 'border border-white/[0.12] bg-[#0C0C0E] text-white hover:bg-[#16161A]',
        secondary: 'border border-white/[0.12] bg-[#141418] text-white hover:bg-[#1C1C22]',
        ghost: 'text-zinc-400 hover:bg-white/[0.06] hover:text-white',
        amber: 'bg-amber-500/15 text-amber-300 border border-amber-500/40 hover:bg-amber-500/25',
      },
      size: {
        default: 'min-h-[44px] px-4 py-2.5',
        sm: 'min-h-[38px] rounded-lg px-3 text-xs',
        lg: 'h-14 rounded-xl px-6 font-display text-xl font-extrabold uppercase tracking-wider',
        icon: 'h-11 w-11 rounded-xl',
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
