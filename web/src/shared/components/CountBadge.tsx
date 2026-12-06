import { cn } from '@/shared/lib/utils';

export interface CountBadgeProps {
  readonly count: number;
  /** What the count is, said in full — the badge's accessible name. */
  readonly label: string;
  /** `destructive` asks for action; `primary` only says how many wait. */
  readonly tone: 'destructive' | 'primary';
}

/**
 * A count beside an entry of the navigation — the devices waiting for approval (plan 17), the
 * decisions waiting for an answer (plan 31). Nothing at zero: a badge is decorative, never an
 * error state of its own.
 */
export function CountBadge({ count, label, tone }: CountBadgeProps): React.JSX.Element | null {
  if (count === 0) {
    return null;
  }

  return (
    <span
      className={cn(
        'inline-flex min-w-4 items-center justify-center rounded-full px-1 text-ui-xs',
        tone === 'destructive'
          ? 'bg-destructive text-destructive-foreground'
          : 'bg-primary text-primary-foreground',
      )}
      aria-label={label}
    >
      {count}
    </span>
  );
}
