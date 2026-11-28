import { clsx } from 'clsx';
import type { ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/**
 * The merger, told about the scale of `styles/globals.css`.
 *
 * Out of the box it knows only Tailwind's own names, and takes any other `text-*` for a color: next to
 * `text-muted-foreground`, `text-ui-sm` was dropped as the "older color", and every tab of the
 * workbench fell back to the browser's 16 px. A token added to the `@theme` there is added here too.
 */
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ['ui', 'ui-sm', 'ui-xs', 'code'],
      font: ['ui', 'code'],
      'font-weight': ['ui-strong'],
      spacing: ['row', 'header', 'rail', 'statusbar', 'touch'],
    },
  },
});

/**
 * Conditional class names, with Tailwind conflicts resolved.
 *
 * `cn('p-2', 'p-4')` is `p-4`, which is what a reader expects. Joining strings by hand produces a
 * style bug that only appears for one combination of props, and only in production.
 */
export function cn(...values: ClassValue[]): string {
  return twMerge(clsx(values));
}
