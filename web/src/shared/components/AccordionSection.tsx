import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { useId } from 'react';

import { cn } from '@/shared/lib/utils';

export interface AccordionSectionProps {
  readonly open: boolean;
  onToggle(): void;
  /** Translated. */
  readonly title: string;
  /** One line under the title, cut with an ellipsis — the full text lives in `aside`. */
  readonly summary?: string;
  /** Beside the title, outside the button: an `InfoTip`, counts. */
  readonly aside?: ReactNode;
  readonly children: ReactNode;
}

/**
 * One group that opens and closes — a button with `aria-expanded` over a region it controls, by the
 * mouse and by Enter or Space. The body is only rendered open, so a long group costs nothing closed.
 */
export function AccordionSection({
  open,
  onToggle,
  title,
  summary,
  aside,
  children,
}: AccordionSectionProps): React.JSX.Element {
  const regionId = useId();
  const titleId = useId();
  const summaryId = useId();
  return (
    <section className="rounded-lg border border-border bg-card">
      <div className="flex items-center gap-2 pr-3">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={regionId}
          aria-labelledby={titleId}
          aria-describedby={summary === undefined ? undefined : summaryId}
          onClick={onToggle}
          className="flex min-h-touch min-w-0 flex-1 items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-ring md:min-h-12"
        >
          <ChevronRight
            className={cn(
              'size-4 shrink-0 text-muted-foreground transition-transform',
              open && 'rotate-90',
            )}
            aria-hidden
          />
          <span className="flex min-w-0 flex-col">
            <span id={titleId} className="text-ui font-ui-strong">
              {title}
            </span>
            {summary !== undefined && (
              <span id={summaryId} className="truncate text-ui-sm text-muted-foreground">
                {summary}
              </span>
            )}
          </span>
        </button>
        {aside}
      </div>
      {open && (
        <div id={regionId} className="border-t border-border">
          {children}
        </div>
      )}
    </section>
  );
}
