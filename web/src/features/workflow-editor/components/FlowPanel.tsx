import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowGraph } from '@remote-claude/contracts';

import { FlowCanvas, FlowLegend, FlowStepList, closedGroups } from '@/features/workflow-flow';
import type { WorkflowGraphViewProps } from '@/features/workflow-flow';
import { Button } from '@/shared/components/ui/button';
import { PressedChoice } from '@/shared/components/PressedChoice';
import { useEditorLayout } from '../hooks/useEditorLayout';

export interface FlowPanelProps {
  readonly workflowId: string;
  readonly name: string;
  readonly graph: WorkflowGraph;
  readonly selected: string | null;
  onSelect(id: string | null): void;
  /** Greyed, and no gesture edits: the text does not read (S-63). */
  readonly dimmed?: boolean;
  /** Ctrl+Z and Ctrl+Shift+Z (or Ctrl+Y) on the drawing undo and redo the text (D-09). */
  onUndo?(): void;
  onRedo?(): void;
  /** The gestures that edit the text (B-16, B-17) and the path of a test to stand out (B-21). */
  readonly gestures?: Pick<
    WorkflowGraphViewProps,
    'onMoved' | 'onLinked' | 'onDropAction' | 'highlighted'
  >;
  /** "Rearrange": the positions written by hand go, the layout places all (S-81). */
  onRearrange?(): void;
}

/** The keys of the history, whatever the system calls its modifier. */
function historyKey(event: KeyboardEvent): 'undo' | 'redo' | null {
  if (!(event.ctrlKey || event.metaKey)) {
    return null;
  }
  const key = event.key.toLowerCase();
  if (key === 'y' || (key === 'z' && event.shiftKey)) {
    return 'redo';
  }
  return key === 'z' ? 'undo' : null;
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
  const holder = useRef<HTMLElement>(null);
  const history = useRef({ undo: props.onUndo, redo: props.onRedo });
  useEffect(() => {
    history.current = { undo: props.onUndo, redo: props.onRedo };
  });

  // One undo for both sides (D-09): the drawing hands its history keys to the text.
  useEffect(() => {
    const element = holder.current as HTMLElement;
    const onKey = (event: KeyboardEvent): void => {
      const which = historyKey(event);
      const run = which === null ? undefined : history.current[which];
      if (run !== undefined) {
        event.preventDefault();
        run();
      }
    };
    element.addEventListener('keydown', onKey);
    return () => {
      element.removeEventListener('keydown', onKey);
    };
  }, []);

  return (
    <section
      ref={holder}
      aria-label={t('workflowEditor.flow.title')}
      className="flex h-full min-h-0 flex-col gap-2 p-2"
    >
      <div className="flex gap-2">
        <PressedChoice<LeftView>
          label={t('workflowEditor.flow.view')}
          value={view}
          options={[
            ['canvas', t('workflowEditor.flow.canvas')],
            ['list', t('workflowEditor.flow.list')],
          ]}
          onChange={setChosen}
        />
        {props.onRearrange !== undefined && (
          <Button
            variant="outline"
            className="ml-auto"
            disabled={props.dimmed === true}
            onClick={props.onRearrange}
          >
            {t('workflowEditor.flow.rearrange')}
          </Button>
        )}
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
            {...(props.dimmed === true ? {} : (props.gestures ?? {}))}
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
