import { ChevronRight } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { cn } from '@/shared/lib/utils';
import { QUICK_ASKS } from '../lib/quick-asks';
import type { Ask, QuickAsk } from '../lib/quick-asks';

/** One request made ready: its icon, its name, and what it does — the name alone names the button. */
function QuickAskRow({
  ask,
  disabled,
  onAsk,
}: {
  readonly ask: QuickAsk;
  readonly disabled: boolean;
  onAsk(ask: Ask): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const id = useId();
  const Icon = ask.icon;
  return (
    <li>
      <button
        type="button"
        disabled={disabled}
        aria-labelledby={`${id}-label`}
        aria-describedby={`${id}-help`}
        className={cn(
          'flex w-full items-center gap-3 rounded-lg border border-border bg-background p-2.5 text-left',
          'transition-colors hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-ring',
          'disabled:cursor-not-allowed disabled:opacity-60',
        )}
        onClick={() => {
          onAsk({ prompt: t(ask.promptKey), intent: ask.intent });
        }}
      >
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Icon aria-hidden className="size-4" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span id={`${id}-label`} className="text-ui-sm font-ui-strong">
            {t(ask.labelKey)}
          </span>
          <span id={`${id}-help`} className="text-ui-xs text-muted-foreground">
            {t(ask.helpKey)}
          </span>
        </span>
        <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      </button>
    </li>
  );
}

/**
 * The requests made ready (plan 41, B-09; D-08): a list of actions, each saying what it does — one
 * click, and the request goes, its words in the conversation as the person's.
 */
export function BuilderQuickAsks({
  disabled,
  onAsk,
}: {
  readonly disabled: boolean;
  onAsk(ask: Ask): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <section aria-label={t('workflowEditor.ask.title')} className="flex flex-col gap-2">
      <h4 className="text-ui-xs font-ui-strong tracking-wide text-muted-foreground uppercase">
        {t('workflowEditor.ask.title')}
      </h4>
      <ul className="flex flex-col gap-1.5">
        {QUICK_ASKS.map((ask) => (
          <QuickAskRow key={ask.id} ask={ask} disabled={disabled} onAsk={onAsk} />
        ))}
      </ul>
    </section>
  );
}
