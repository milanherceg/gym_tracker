import * as React from 'react';
import { cn } from '@/lib/utils';

const Label = React.forwardRef<
  HTMLLabelElement,
  React.LabelHTMLAttributes<HTMLLabelElement>
>(({ className, ...props }, ref) => (
  <label
    ref={ref}
    className={cn('font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-zinc-400 leading-none', className)}
    {...props}
  />
));
Label.displayName = 'Label';

export { Label };
