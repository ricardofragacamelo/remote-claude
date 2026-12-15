import { useTranslation } from 'react-i18next';
import type { WorkflowGraph } from '@remote-claude/contracts';

import { cn } from '@/shared/lib/utils';
import type { DrawnState } from '../lib/flow-graph';
import { KIND_LOOKS, nodeName } from '../lib/flow-words';
import { ErrorCount, StateBadge } from './StateBadge';

export interface FlowStepListProps {
  readonly graph: WorkflowGraph;
  readonly selected: string | null;
  onSelect(id: string): void;
  readonly states?: ReadonlyMap<string, DrawnState>;
  /** The accessible name of the list — translated. */
  readonly label: string;
}

/**
 * The steps of the flow as a list (plan 36, B-09; S-39) — the accessible equal of the canvas: one item
 * per node, in the order of the text, with its kind, its errors and — in a run — its state; choosing
 * one here chooses it on the canvas.
 */
export function FlowStepList({
  graph,
  selected,
  onSelect,
  states,
  label,
}: FlowStepListProps): React.JSX.Element {
  const { t } = useTranslation();
  // A group comes before its steps in the graph, so its depth is known when theirs is asked.
  const depth = new Map<string | null, number>([[null, -1]]);
  for (const node of graph.nodes) {
    depth.set(node.id, (depth.get(node.group) as number) + 1);
  }

  const notes = graph.notes ?? [];
  return (
    <>
      <ol aria-label={label} className="flex flex-col gap-0.5 text-ui-sm">
        {graph.nodes.map((node) => {
          const look = KIND_LOOKS[node.kind];
          const Icon = look.icon;
          const drawn = states?.get(node.id);
          return (
            <li
              key={node.id}
              style={{ paddingInlineStart: `${String((depth.get(node.id) as number) * 12)}px` }}
            >
              <button
                type="button"
                data-step={node.id}
                aria-current={selected === node.id ? 'true' : undefined}
                onClick={() => {
                  onSelect(node.id);
                }}
                className={cn(
                  'flex w-full items-center gap-2 rounded px-2 py-1 text-left hover:bg-muted',
                  selected === node.id && 'bg-muted font-ui-strong',
                )}
              >
                <Icon aria-hidden className="size-3.5 shrink-0" />
                <span className="truncate">{nodeName(node, t(look.key))}</span>
                <span className="text-muted-foreground">{t(look.key)}</span>
                <ErrorCount count={node.errors.length} className="ml-auto" />
                {drawn !== undefined && <StateBadge state={drawn.state} className="ml-auto" />}
              </button>
            </li>
          );
        })}
      </ol>
      {notes.length > 0 && (
        // The notes of the canvas, apart from the steps — never one of them (plan 40, S-61).
        <section aria-label={t('workflowFlow.note.list')} className="mt-3 border-t pt-2">
          <h4 className="px-2 text-ui-xs uppercase text-muted-foreground">
            {t('workflowFlow.note.list')}
          </h4>
          <ul className="flex flex-col gap-1 px-2 text-ui-sm">
            {notes.map((note) => (
              <li key={note.id} className="whitespace-pre-wrap break-words text-muted-foreground">
                {note.text === '' ? t('workflowFlow.note.empty') : note.text}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
