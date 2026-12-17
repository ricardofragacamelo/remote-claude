import { useTranslation } from 'react-i18next';

import { FlowCanvas, MARK_LOOKS } from '@/features/workflow-flow';
import type { ChangeMark } from '@/features/workflow-flow';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/utils';
import type { ProposalDiff } from '../lib/proposal-diff';

const MARKS: readonly ChangeMark[] = ['added', 'removed', 'changed'];

/** The words of each mark with how many steps have it — named in full for the check. */
const COUNT_KEYS: Readonly<Record<ChangeMark, string>> = {
  added: 'workflowEditor.preview.added',
  removed: 'workflowEditor.preview.removed',
  changed: 'workflowEditor.preview.changed',
};

/**
 * What each mark is, how many steps have it and which — the equal of the drawing for who reads it —,
 * and what of the top changes too (plan 41, S-45).
 */
export function DiffLegend({ diff }: { readonly diff: ProposalDiff }): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-1 text-ui-sm">
      <ul
        aria-label={t('workflowEditor.preview.legend')}
        className="flex flex-wrap gap-x-4 gap-y-1"
      >
        {MARKS.map((mark) => {
          const { icon: Icon, tone } = MARK_LOOKS[mark];
          const steps = diff.steps[mark];
          return (
            <li key={mark} className={cn('flex items-center gap-1', tone)}>
              <Icon aria-hidden className="size-3.5 shrink-0" />
              <span>{t(COUNT_KEYS[mark], { count: steps.length })}</span>
              {steps.length > 0 && <span className="font-mono text-ui-xs">{steps.join(', ')}</span>}
            </li>
          );
        })}
      </ul>
      {diff.top.length > 0 && (
        <p>{t('workflowEditor.preview.top', { fields: diff.top.join(', ') })}</p>
      )}
      <p className="text-ui-xs text-muted-foreground">{t('workflowEditor.preview.renamed')}</p>
    </div>
  );
}

/**
 * The drawing with the proposal over it (plan 41, B-08; D-07): the steps added, taken out and changed,
 * each with its mark, the new links dashed, and nothing to edit while it is open. Applying and
 * discarding are the same as on the card of the assistant.
 */
export function ProposalPreview({
  name,
  diff,
  valid,
  errors,
  onApply,
  onDiscard,
  onClose,
}: {
  readonly name: string;
  readonly diff: ProposalDiff;
  readonly valid: boolean;
  /** How many problems the proposal still has (S-48). */
  readonly errors: number;
  onApply(): void;
  onDiscard(): void;
  onClose(): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <section
      aria-label={t('workflowEditor.preview.title')}
      className="flex h-full min-h-0 flex-col"
    >
      <div className="flex flex-col gap-2 border-b bg-background px-2 py-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-ui font-ui-strong">{t('workflowEditor.preview.title')}</h3>
          {!valid && (
            <p role="note" className="text-ui-sm text-warning">
              {t('workflowEditor.builder.invalid', { count: errors })}
            </p>
          )}
          <div className="ml-auto flex flex-wrap items-center gap-2 [&>button]:whitespace-nowrap">
            <Button size="sm" onClick={onApply}>
              {t('workflowEditor.preview.apply')}
            </Button>
            <Button size="sm" variant="outline" onClick={onDiscard}>
              {t('workflowEditor.preview.discard')}
            </Button>
            <Button size="sm" variant="ghost" onClick={onClose}>
              {t('workflowEditor.preview.close')}
            </Button>
          </div>
        </div>
        <DiffLegend diff={diff} />
      </div>
      <div className="min-h-0 flex-1">
        <FlowCanvas
          graph={diff.graph}
          label={t('workflowEditor.preview.canvasLabel', { name })}
          selected={null}
          onSelect={() => undefined}
          marks={diff.marks}
          newLinks={diff.links}
        />
      </div>
    </section>
  );
}
