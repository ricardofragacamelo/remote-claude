import type { ReactNode } from 'react';

import { EmptyState } from '@/shared/components/EmptyState';
import { Button } from '@/shared/components/ui/button';

/**
 * An empty state of the usage screen with the one thing to do about it — a filter to clear, a first
 * budget to create — and, beside it, what else helps (a "learn more").
 */
export function UsageEmptyState({
  title,
  description,
  actionLabel,
  onAction,
  children,
}: {
  readonly title: string;
  readonly description: string;
  readonly actionLabel: string;
  onAction(): void;
  readonly children?: ReactNode;
}): React.JSX.Element {
  return (
    <EmptyState
      title={title}
      description={description}
      action={
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <Button variant="outline" onClick={onAction}>
            {actionLabel}
          </Button>
          {children}
        </div>
      }
    />
  );
}
