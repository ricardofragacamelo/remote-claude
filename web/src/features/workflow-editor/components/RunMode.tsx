import { useId } from 'react';
import { Pencil, Radio } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { RunPanel } from '@/features/workflow';
import { Button } from '@/shared/components/ui/button';

export interface RunModeProps {
  readonly runId: string;
  /** "Back to editing": the mode ends, the run goes on (S-96). */
  onBack(): void;
  /** A session of the run opened in the panel of its folder. */
  onWatchSession(session: { readonly id: string; readonly folder: string }): void;
}

/**
 * The mode Run of the editor (plan 42, B-15, D-11): the run started from the editor, in the panel of a
 * run — the same drawing with the states coming live through the watch of plan 32 (S-95), the runs of
 * the node chosen beside it, the timeline —, and "Back to editing", which leaves the run going.
 */
export function RunMode({ runId, onBack, onWatchSession }: RunModeProps): React.JSX.Element {
  const { t } = useTranslation();
  const title = useId();
  return (
    <section aria-labelledby={title} className="flex h-full min-h-0 flex-col">
      <header className="flex flex-wrap items-center gap-2 border-b bg-sidebar px-3 py-1.5">
        <Radio aria-hidden className="size-4 text-primary motion-safe:animate-pulse" />
        <h2 id={title} className="text-ui-sm font-ui-strong">
          {t('workflowEditor.runMode.title')}
        </h2>
        <p className="text-ui-xs text-muted-foreground">{t('workflowEditor.runMode.help')}</p>
        <Button variant="outline" size="sm" className="ml-auto gap-1.5" onClick={onBack}>
          <Pencil aria-hidden className="size-4" />
          {t('workflowEditor.runMode.back')}
        </Button>
      </header>
      <div className="min-h-0 flex-1 overflow-auto p-3">
        <RunPanel runId={runId} place={{ tab: 'flow' }} onWatchSession={onWatchSession} />
      </div>
    </section>
  );
}
