import { cva } from 'class-variance-authority';
import type { VariantProps } from 'class-variance-authority';
import type { LucideIcon } from 'lucide-react';

import { cn } from '@/shared/lib/utils';

const badge = cva(
  'inline-flex h-6 shrink-0 items-center gap-1 rounded-full border px-2 text-ui-xs font-ui-strong whitespace-nowrap',
  {
    variants: {
      tone: {
        neutral: 'border-border bg-muted text-muted-foreground',
        primary: 'border-primary/30 bg-primary/10 text-primary',
        success: 'border-success/30 bg-success/10 text-success',
        warning: 'border-warning/40 bg-warning/15 text-warning',
        destructive: 'border-destructive/30 bg-destructive/10 text-destructive',
      },
    },
    defaultVariants: { tone: 'neutral' },
  },
);

export type BadgeTone = NonNullable<VariantProps<typeof badge>['tone']>;

export interface BadgeProps extends VariantProps<typeof badge> {
  /** Translated — what the state is called. */
  readonly label: string;
  readonly icon?: LucideIcon;
  readonly className?: string;
}

/**
 * A state named on the row it belongs to — where a value comes from, whether it waits, whether it is
 * locked —, with a tone and an icon, so it reads without colour too. A state is never only a tooltip
 * (web/03 · Qualidade de interface).
 */
export function Badge({ label, icon: Icon, tone, className }: BadgeProps): React.JSX.Element {
  return (
    <span className={cn(badge({ tone }), className)}>
      {Icon !== undefined && <Icon className="size-3.5" aria-hidden />}
      {label}
    </span>
  );
}
