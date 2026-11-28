import { useId } from 'react';

import { Sheet, SheetContent } from '@/shared/components/ui/sheet';
import type { LogEntry } from '../types/logs';
import { LogDetail } from './LogDetail';

export interface LineDetailPaneProps {
  readonly entry: LogEntry | null;
  readonly desktop: boolean;
  onCopy(text: string): void;
  onClose(): void;
}

/**
 * Where an opened line shows (plan 18, B-17, B-23): under the list from `md` up — the list keeps one
 * fixed height per row, which is what lets twenty thousand of them scroll —, and the whole screen
 * below it.
 */
export function LineDetailPane({
  entry,
  desktop,
  onCopy,
  onClose,
}: LineDetailPaneProps): React.JSX.Element | null {
  const headingId = useId();

  if (entry === null) {
    return null;
  }

  const detail = (
    <LogDetail entry={entry} headingId={headingId} onCopy={onCopy} onClose={onClose} />
  );

  if (desktop) {
    return (
      <section aria-labelledby={headingId} className="rounded-lg border border-border p-3">
        {detail}
      </section>
    );
  }

  return (
    <Sheet
      open
      // Controlled, with no trigger of its own: the only change it ever asks for is to close.
      onOpenChange={onClose}
    >
      <SheetContent
        side="bottom"
        aria-labelledby={headingId}
        aria-describedby={undefined}
        className="h-dvh overflow-y-auto"
        onOpenAutoFocus={(event) => {
          // On the heading, not on its first button: a button would show its tooltip on focus, and
          // the first Esc would close the tooltip instead of the sheet.
          event.preventDefault();
          document.getElementById(headingId)?.focus();
        }}
      >
        {detail}
      </SheetContent>
    </Sheet>
  );
}
