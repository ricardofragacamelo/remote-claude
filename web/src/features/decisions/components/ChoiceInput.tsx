export interface ChoiceInputProps {
  readonly type: 'radio' | 'checkbox';
  /** The question it answers — the group of a radio. */
  readonly name: string;
  readonly value: string;
  readonly checked: boolean;
  /** Its place among the choices, counted from 0 — the digit that chooses it (D-18). */
  readonly index: number;
  readonly disabled?: boolean;
  onChoose(value: string): void;
  /** A key pressed on it — the card's shortcuts (D-18); whether the card used it. */
  onKey(key: string): boolean;
}

/** One choice of a question: chosen by a click, or by its digit with the focus on the card (D-18). */
export function ChoiceInput({
  type,
  name,
  value,
  checked,
  index,
  disabled = false,
  onChoose,
  onKey,
}: ChoiceInputProps): React.JSX.Element {
  return (
    <input
      type={type}
      name={name}
      value={value}
      checked={checked}
      disabled={disabled}
      onChange={() => {
        onChoose(value);
      }}
      onKeyDown={(event) => {
        if (onKey(event.key)) {
          event.preventDefault();
        }
      }}
      aria-keyshortcuts={String(index + 1)}
    />
  );
}
