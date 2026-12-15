import { useTranslation } from 'react-i18next';

import { cn } from '@/shared/lib/utils';
import type { NodeState } from '../lib/flow-graph';
import { EDGE_KEYS, KIND_LOOKS, STATE_LOOKS } from '../lib/flow-words';
import type { EdgeKind, NodeKind } from '../lib/flow-words';

export interface FlowLegendProps {
  /** Show the states of a run too. */
  readonly withStates?: boolean;
  /** A button over the canvas that opens the legend over it, instead of a block under it (plan 39, D-15). */
  readonly floating?: boolean;
}

const KINDS: readonly NodeKind[] = [
  'trigger',
  'session',
  'human',
  'notify',
  'wait',
  'check',
  'run',
  'answer',
  'group',
  'end',
  'fail',
  'missing',
];
const EDGES: readonly EdgeKind[] = ['next', 'branch', 'else', 'loopBack', 'error', 'exhausted'];
const STATES: readonly NodeState[] = ['done', 'running', 'waiting', 'failed', 'skipped', 'notRun'];

/** What each edge means, beside its word. */
const EDGE_HELP: Readonly<Record<EdgeKind, string>> = {
  next: 'workflowFlow.legend.next',
  branch: 'workflowFlow.legend.branch',
  else: 'workflowFlow.legend.else',
  loopBack: 'workflowFlow.legend.loopBack',
  error: 'workflowFlow.legend.error',
  exhausted: 'workflowFlow.legend.exhausted',
};

/**
 * The legend of the flow (plan 36, B-09; S-36): each kind of node with its icon, each kind of edge
 * with what it means, and — in a run — each state with its colour, icon and word.
 */
export function FlowLegend({
  withStates = false,
  floating = false,
}: FlowLegendProps): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <details className={cn('text-ui-sm', floating ? 'relative' : 'rounded border bg-card p-2')}>
      <summary
        className={cn(
          'cursor-pointer font-ui-strong',
          floating && 'list-none rounded-md border bg-card px-2.5 py-1.5 hover:bg-muted',
        )}
      >
        {t('workflowFlow.legend.title')}
      </summary>
      <div
        className={cn(
          'mt-2 grid gap-3 sm:grid-cols-3',
          floating &&
            'absolute right-0 z-10 w-[36rem] max-w-[80vw] rounded-md border bg-popover p-3 text-popover-foreground shadow-lg',
        )}
      >
        <ul aria-label={t('workflowFlow.legend.kinds')} className="flex flex-col gap-1">
          {KINDS.map((kind) => {
            const Icon = KIND_LOOKS[kind].icon;
            return (
              <li key={kind} className="flex items-center gap-2">
                <Icon aria-hidden className="size-3.5" />
                {t(KIND_LOOKS[kind].key)}
              </li>
            );
          })}
        </ul>
        <ul aria-label={t('workflowFlow.legend.edges')} className="flex flex-col gap-1">
          {EDGES.map((edge) => (
            <li key={edge}>
              {t('workflowFlow.legend.entry', {
                name: t(EDGE_KEYS[edge]),
                meaning: t(EDGE_HELP[edge]),
              })}
            </li>
          ))}
        </ul>
        {withStates && (
          <ul aria-label={t('workflowFlow.legend.states')} className="flex flex-col gap-1">
            {STATES.map((state) => {
              const look = STATE_LOOKS[state];
              const Icon = look.icon;
              return (
                <li key={state} className={cn('flex items-center gap-2', look.tone)}>
                  <Icon aria-hidden className="size-3.5" />
                  {t(look.key)}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </details>
  );
}
