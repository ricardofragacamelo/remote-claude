import { useMemo, useState } from 'react';
import { useReactFlow } from '@xyflow/react';
import { Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { WorkflowGraphNode } from '@remote-claude/contracts';

import { searchSteps, stepThrough } from '../lib/flow-search';

/**
 * The search of a step on the canvas (plan 40, B-11; D-10): what it finds, "2 of 5" said aloud, Enter
 * to the next, Shift+Enter to the one before — each framed and chosen —, Esc to close it.
 */
export function FlowSearch({
  nodes,
  labelOf,
  onChoose,
  onClose,
}: {
  readonly nodes: readonly WorkflowGraphNode[];
  labelOf(node: WorkflowGraphNode): string;
  onChoose(id: string): void;
  onClose(): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const flow = useReactFlow();
  const [query, setQuery] = useState('');
  const [at, setAt] = useState(-1);
  const found = useMemo(() => searchSteps(nodes, query, labelOf), [nodes, query, labelOf]);

  const go = (step: 1 | -1): void => {
    const next = stepThrough(found, at, step);
    setAt(next);
    const id = found[next];
    if (id !== undefined) {
      onChoose(id);
      void flow.fitView({ nodes: [{ id }], maxZoom: 1.2, duration: 200 });
    }
  };

  const count =
    query.trim() === ''
      ? ''
      : found.length === 0
        ? t('workflowFlow.search.none')
        : t('workflowFlow.search.count', { at: Math.max(at, 0) + 1, of: found.length });

  return (
    <div className="nodrag nopan flex items-center gap-1.5 rounded-md border bg-background px-2 shadow-md">
      <Search aria-hidden className="size-3.5 text-muted-foreground" />
      <input
        // eslint-disable-next-line jsx-a11y/no-autofocus -- Ctrl+F opens the search to type in it
        autoFocus
        type="search"
        value={query}
        aria-label={t('workflowFlow.search.label')}
        placeholder={t('workflowFlow.search.hint')}
        onChange={(event) => {
          setQuery(event.target.value);
          setAt(-1);
        }}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === 'Enter') {
            event.preventDefault();
            go(event.shiftKey ? -1 : 1);
          } else if (event.key === 'Escape') {
            onClose();
          }
        }}
        className="h-8 w-48 bg-transparent text-ui outline-none"
      />
      <span aria-live="polite" className="min-w-16 text-ui-xs text-muted-foreground">
        {count}
      </span>
    </div>
  );
}
