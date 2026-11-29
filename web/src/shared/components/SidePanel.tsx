import type { ReactNode } from 'react';

import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/shared/components/ui/sheet';
import { useIsDesktop } from '@/shared/hooks/useMediaQuery';
import { cn } from '@/shared/lib/utils';

export interface SidePanelProps {
  /** Translated — the panel's accessible name, as a landmark beside the list and as a sheet. */
  readonly label: string;

  /** What closing the sheet does — the address is the open state, so this changes it. */
  onClose(): void;

  /** Its width beside the list, from `md`. */
  readonly className: string;
  readonly children: ReactNode;
}

/**
 * The panel of what a list has open — a device (plan 17), a session's usage (plan 16): beside the
 * list from `md`, a sheet from the right below it. `open` is always true: the address is the open
 * state, so all Radix ever asks through `onOpenChange` is to close it.
 */
export function SidePanel({
  label,
  onClose,
  className,
  children,
}: SidePanelProps): React.JSX.Element {
  return useIsDesktop() ? (
    <aside
      aria-label={label}
      className={cn('w-full shrink-0 border-l border-border pl-4', className)}
    >
      {children}
    </aside>
  ) : (
    <Sheet open onOpenChange={onClose}>
      <SheetContent side="right" className="overflow-y-auto">
        <SheetTitle className="sr-only">{label}</SheetTitle>
        <SheetDescription className="sr-only">{label}</SheetDescription>
        {children}
      </SheetContent>
    </Sheet>
  );
}
