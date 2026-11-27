import type { ReactNode } from 'react';

import { DialogFrame } from '@/shared/components/DialogFrame';

export interface ReadOnlyTextDialogProps {
  readonly open: boolean;
  onClose(): void;

  /** Translated. */
  readonly title: string;
  readonly description: string;
  readonly fieldLabel: string;
  readonly text: string;
  readonly rows: number;
  readonly footer: ReactNode;
}

/**
 * A dialog around a text to read and not change — the paste to confirm, the terminal as text. A
 * read-only text area: the keyboard reaches it, a screen reader reads it line by line.
 */
export function ReadOnlyTextDialog({
  open,
  onClose,
  title,
  description,
  fieldLabel,
  text,
  rows,
  footer,
}: ReadOnlyTextDialogProps): React.JSX.Element {
  return (
    <DialogFrame
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      footer={footer}
    >
      <textarea
        readOnly
        aria-label={fieldLabel}
        value={text}
        rows={rows}
        className="w-full rounded-md border border-border bg-muted p-2 font-code text-code"
      />
    </DialogFrame>
  );
}
