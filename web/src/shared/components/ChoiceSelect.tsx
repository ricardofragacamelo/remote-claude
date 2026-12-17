import { cn } from '@/shared/lib/utils';

/** The look of every input and select of a form: the height, the border, the focus ring. */
export const FORM_CONTROL =
  'h-10 w-full min-w-0 rounded-lg border bg-background px-3 text-ui md:h-8 ' +
  'focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-60';

/** The border of a form control: the destructive one when what it holds is refused. */
export const formControlBorder = (invalid: boolean): string =>
  invalid ? 'border-destructive' : 'border-border';

/** The one select of a form: a value of a set, empty for none — [onPick] gets `null` for it. */
export function ChoiceSelect({
  value,
  invalid = false,
  className,
  onPick,
  children,
  ...attributes
}: {
  readonly value: string;
  readonly invalid?: boolean;
  readonly className?: string | false;
  onPick(value: string | null): void;
  readonly children: React.ReactNode;
} & Omit<
  React.SelectHTMLAttributes<HTMLSelectElement>,
  'value' | 'onChange' | 'className' | 'children'
>): React.JSX.Element {
  return (
    <select
      {...attributes}
      value={value}
      aria-invalid={invalid}
      className={cn(FORM_CONTROL, formControlBorder(invalid), className)}
      onChange={(event) => {
        onPick(event.target.value === '' ? null : event.target.value);
      }}
    >
      {children}
    </select>
  );
}
