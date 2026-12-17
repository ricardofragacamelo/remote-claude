import { cva } from 'class-variance-authority';
import type { VariantProps } from 'class-variance-authority';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { cn } from '@/shared/lib/utils';

const callout = cva('flex items-start gap-3 rounded-lg border p-3 text-ui', {
  variants: {
    tone: {
      info: 'border-primary/30 bg-primary/5',
      warning: 'border-warning/40 bg-warning/10',
      destructive: 'border-destructive/30 bg-destructive/10',
    },
  },
  defaultVariants: { tone: 'info' },
});

const iconTone = {
  info: 'text-primary',
  warning: 'text-warning',
  destructive: 'text-destructive',
} as const;

export interface CalloutProps extends VariantProps<typeof callout> {
  readonly icon: LucideIcon;
  /** Translated. */
  readonly title: string;
  readonly children?: ReactNode;
  /** What to do about it, beside the text. */
  readonly action?: ReactNode;
}

/**
 * A state of the whole screen said above it — read-only for this person, waiting for a restart,
 * something refused — with what it means and, when there is one, what to do.
 */
export function Callout({
  icon: Icon,
  title,
  children,
  action,
  tone,
}: CalloutProps): React.JSX.Element {
  const shade = iconTone[tone ?? 'info'];
  return (
    <div role="status" className={callout({ tone })}>
      <Icon className={cn('mt-0.5 size-4 shrink-0', shade)} aria-hidden />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="font-ui-strong">{title}</p>
        {children !== undefined && (
          <div className="text-ui-sm text-muted-foreground">{children}</div>
        )}
      </div>
      {action}
    </div>
  );
}
