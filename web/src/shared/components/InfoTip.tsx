import { Info } from 'lucide-react';
import type { ReactNode } from 'react';

import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';

export interface InfoTipSection {
  /** Translated — "What it is for", "What it does to the system". */
  readonly heading: string;
  readonly body: ReactNode;
}

export interface InfoTipProps {
  /** Translated — the accessible name of the button: "About <name>". */
  readonly label: string;
  readonly sections: readonly InfoTipSection[];
}

/**
 * The help of one item where the doubt comes up: an `i` that opens a tooltip with headed sections —
 * by the mouse, and by the keyboard on focus; `Esc` closes it.
 */
export function InfoTip({ label, sections }: InfoTipProps): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={label}
          className="inline-flex size-6 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          <Info className="size-4" aria-hidden />
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" align="start" className="block max-w-sm p-3">
        <div className="flex flex-col gap-2">
          {sections.map((section) => (
            <div key={section.heading} className="flex flex-col gap-0.5">
              <p className="text-ui-xs font-ui-strong uppercase tracking-wide text-muted-foreground">
                {section.heading}
              </p>
              <div className="text-ui-sm leading-snug">{section.body}</div>
            </div>
          ))}
        </div>
      </TooltipContent>
    </Tooltip>
  );
}
