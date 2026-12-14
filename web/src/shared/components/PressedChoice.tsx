import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/utils';

export interface PressedChoiceProps<T extends string> {
  /** The accessible name of the group — translated. */
  readonly label: string;
  readonly value: T;
  /** Each choice, and its words — translated. */
  readonly options: readonly (readonly [T, string])[];
  onChange(value: T): void;
  readonly className?: string;
}

/**
 * One choice among a few, as a group of buttons pressed or not — the view of a panel, the tab of a
 * side. The pressed one is the choice; a screen reader hears which.
 */
export function PressedChoice<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
}: PressedChoiceProps<T>): React.JSX.Element {
  return (
    <div role="group" aria-label={label} className={cn('flex flex-wrap gap-1', className)}>
      {options.map(([option, words]) => (
        <Button
          key={option}
          variant={option === value ? 'primary' : 'outline'}
          aria-pressed={option === value}
          onClick={() => {
            onChange(option);
          }}
        >
          {words}
        </Button>
      ))}
    </div>
  );
}
