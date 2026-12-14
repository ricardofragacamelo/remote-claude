import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowGraph } from '@remote-claude/contracts';

import { FlowCanvas, FlowLegend, FlowStepList, closedGroups } from '@/features/workflow-flow';
import { Button } from '@/shared/components/ui/button';
import { useEditorLayout } from '../hooks/useEditorLayout';

export interface FlowPanelProps {
  readonly workflowId: string;
  readonly name: string;
  readonly graph: WorkflowGraph;
  readonly selected: string | null;
  onSelect(id: string | null): void;
  /** Greyed, and no gesture edits: the text does not read (S-63). */
  readonly dimmed?: boolean;
}

/** What the left of the editor shows: the canvas, or the list of steps that is its equal (S-39). */
type LeftView = 'canvas' | 'list';

/**
 * The left of the editor (plan 36, B-08, B-09): the canvas or the list of steps — the list first when
 * the graph passes the ceiling of what is drawn open (D-07) —, the notes of a closed or degraded
 * drawing, and the legend. Closing and opening a group is view state, kept with the layout (S-83).
 */
export function FlowPanel(props: FlowPanelProps): React.JSX.Element {
  const { t } = useTranslation();
  const { graph } = props;
  const { layout, toggleGroup } = useEditorLayout(props.workflowId);
  const [chosen, setChosen] = useState<LeftView | null>(null);
  const closedByPerson = useMemo(() => new Set(layout.closed), [layout.closed]);
  const openedByPerson = useMemo(() => new Set(layout.opened), [layout.opened]);
  const view: LeftView = chosen ?? (graph.collapsed ? 'list' : 'canvas');

  return (
    <section
      aria-label={t('workflowEditor.flow.title')}
      className="flex h-full min-h-0 flex-col gap-2 p-2"
    >
      <div role="group" aria-label={t('workflowEditor.flow.view')} className="flex gap-2">
        {(['canvas', 'list'] as const).map((each) => (
          <Button
            key={each}
            variant={view === each ? 'primary' : 'outline'}
            aria-pressed={view === each}
            onClick={() => {
              setChosen(each);
            }}
          >
            {t(each === 'canvas' ? 'workflowEditor.flow.canvas' : 'workflowEditor.flow.list')}
          </Button>
        ))}
      </div>
      {graph.collapsed && (
        <p role="note" className="text-ui-sm text-muted-foreground">
          {t('workflowEditor.flow.collapsed')}
        </p>
      )}
      {graph.layoutDegraded && (
        <p role="note" className="text-ui-sm text-warning">
          {t('workflowEditor.flow.degraded')}
        </p>
      )}
      <div className="min-h-0 flex-1 overflow-auto">
        {view === 'canvas' ? (
          <FlowCanvas
            graph={graph}
            label={t('workflowEditor.flow.canvasLabel', { name: props.name })}
            selected={props.selected}
            onSelect={props.onSelect}
            closedByPerson={closedByPerson}
            openedByPerson={openedByPerson}
            onToggleGroup={(id) => {
              toggleGroup(id, closedGroups(graph, closedByPerson, openedByPerson).has(id));
            }}
            {...(props.dimmed === undefined ? {} : { dimmed: props.dimmed })}
          />
        ) : (
          <FlowStepList
            graph={graph}
            label={t('workflowEditor.flow.listLabel')}
            selected={props.selected}
            onSelect={props.onSelect}
          />
        )}
      </div>
      <FlowLegend />
    </section>
  );
}
