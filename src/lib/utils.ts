import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function blurActiveElement() {
  if (typeof document !== 'undefined') {
    (document.activeElement as HTMLElement | null)?.blur();
  }
}
