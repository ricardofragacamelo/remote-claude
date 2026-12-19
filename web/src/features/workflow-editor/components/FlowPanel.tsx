import { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowGraph } from '@remote-claude/contracts';

import { FlowCanvas, FlowLegend, FlowStepList, closedGroups } from '@/features/workflow-flow';
import type { WorkflowGraphViewProps } from '@/features/workflow-flow';
import type { FocusKeyContextProps } from '@/features/commands';
import { ArrowDown, ArrowRight, ImageDown } from 'lucide-react';

import { IconButton } from '@/shared/components/IconButton';
import { Button } from '@/shared/components/ui/button';
import { IconMenu } from '@/shared/components/IconMenu';
import { DropdownMenuItem } from '@/shared/components/ui/dropdown-menu';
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
    'onMoved' | 'onLinked' | 'onDropAction' | 'highlighted' | 'simulated' | 'failures' | 'editing'
  >;
  /** What makes the shortcuts of the canvas live while the focus is in it (plan 40, D-03). */
  readonly focusKeys?: FocusKeyContextProps;
  /** Why the last gesture on the canvas did nothing — said in words (plan 40, S-35, S-49). */
  readonly notice?: string | null;
  /** Which way the drawing flows, and the way to turn it (plan 40, B-16). */
  readonly direction?: {
    readonly value: 'down' | 'right';
    onChange(value: 'down' | 'right'): void;
  };
  /** The drawing as an image, SVG or PNG (plan 40, B-19). */
  onExport?(format: 'svg' | 'png'): void;
  /** "Rearrange": the positions written by hand go, the layout places all (S-81). */
  onRearrange?(): void;
  /** What floats over the drawing, outside it — the list of actions of a "+" (plan 40, B-07). */
  readonly overlay?: React.ReactNode;
  /** The control of a layer of the drawing, in its bar — "where it fails most" (plan 42, B-16). */
  readonly layer?: React.ReactNode;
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

/** The bar over the drawing: the view, the note of a sketch, "Rearrange" and the legend (D-15). */
interface FlowToolbarProps {
  readonly view: LeftView;
  onView(view: LeftView): void;
  readonly sketch: boolean;
  readonly dimmed: boolean;
  onRearrange?(): void;
  readonly direction?: FlowPanelProps['direction'];
  onExport?(format: 'svg' | 'png'): void;
  readonly layer?: React.ReactNode;
}

/** The way the drawing flows, turned by one button: down, or right (plan 40, B-16; D-05). */
function DirectionButton({
  direction,
  dimmed,
}: {
  readonly direction: NonNullable<FlowPanelProps['direction']>;
  readonly dimmed: boolean;
}): React.JSX.Element {
  const { t } = useTranslation();
  const right = direction.value === 'right';
  return (
    <IconButton
      icon={right ? ArrowRight : ArrowDown}
      label={t(right ? 'workflowEditor.flow.toDown' : 'workflowEditor.flow.toRight')}
      disabled={dimmed}
      onClick={() => {
        direction.onChange(right ? 'down' : 'right');
      }}
    />
  );
}

/** The drawing as an image: SVG or PNG (plan 40, B-19). */
function ExportMenu({ onExport }: { onExport(format: 'svg' | 'png'): void }): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <IconMenu icon={ImageDown} label={t('workflowEditor.flow.export')}>
      <DropdownMenuItem
        onSelect={() => {
          onExport('svg');
        }}
      >
        {t('workflowEditor.flow.exportSvg')}
      </DropdownMenuItem>
      <DropdownMenuItem
        onSelect={() => {
          onExport('png');
        }}
      >
        {t('workflowEditor.flow.exportPng')}
      </DropdownMenuItem>
    </IconMenu>
  );
}

function FlowToolbar(props: FlowToolbarProps): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-center gap-2 border-b bg-background px-2 py-1">
      <PressedChoice<LeftView>
        label={t('workflowEditor.flow.view')}
        value={props.view}
        options={[
          ['canvas', t('workflowEditor.flow.canvas')],
          ['list', t('workflowEditor.flow.list')],
        ]}
        onChange={props.onView}
        size="sm"
      />
      {props.sketch && (
        <p role="note" className="flex items-center gap-1 text-ui-sm text-warning">
          {t('workflowEditor.flow.sketch')}
        </p>
      )}
      {props.layer}
      <div className="ml-auto flex items-center gap-2">
        {props.direction !== undefined && (
          <DirectionButton direction={props.direction} dimmed={props.dimmed} />
        )}
        {props.onExport !== undefined && <ExportMenu onExport={props.onExport} />}
        {props.onRearrange !== undefined && (
          <Button variant="outline" size="sm" disabled={props.dimmed} onClick={props.onRearrange}>
            {t('workflowEditor.flow.rearrange')}
          </Button>
        )}
        <FlowLegend floating />
      </div>
    </div>
  );
}

/** What the drawing says above it: closed past the ceiling, a grid past the deadline, a gesture refused. */
function FlowNotes({
  graph,
  notice,
}: {
  readonly graph: WorkflowGraph;
  readonly notice: string | null;
}): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <>
      {graph.collapsed && (
        <p role="note" className="px-2 py-1 text-ui-sm text-muted-foreground">
          {t('workflowEditor.flow.collapsed')}
        </p>
      )}
      {graph.layoutDegraded && (
        <p role="note" className="px-2 py-1 text-ui-sm text-warning">
          {t('workflowEditor.flow.degraded')}
        </p>
      )}
      {notice !== null && (
        <p role="alert" className="px-2 py-1 text-ui-sm text-destructive">
          {notice}
        </p>
      )}
    </>
  );
}

/** What the bar of the drawing does when the editor gives it: rearrange, turn, export. */
function toolbarExtras(
  props: FlowPanelProps,
): Pick<FlowToolbarProps, 'onRearrange' | 'direction' | 'onExport'> {
  return {
    ...(props.onRearrange === undefined ? {} : { onRearrange: props.onRearrange }),
    ...(props.direction === undefined ? {} : { direction: props.direction }),
    ...(props.onExport === undefined ? {} : { onExport: props.onExport }),
  };
}

/**
 * The drawing of the editor (plan 36, B-08, B-09; plan 39, B-13; D-15): the canvas or the list of
 * steps — the list first when the graph passes the ceiling of what is drawn open —, a bar over it
 * with the view, "Rearrange" and the legend, the note of a sketch (a text with problems, drawn all
 * the same, D-08) and of a closed or degraded drawing. Closing and opening a group is view state,
 * kept with the layout (S-83).
 */
export function FlowPanel(props: FlowPanelProps): React.JSX.Element {
  const { t } = useTranslation();
  const { graph } = props;
  // The view chosen is kept with the layout: a change of mode or of columns draws it anew (plan 39).
  const { layout, toggleGroup, setFlowView } = useEditorLayout(props.workflowId);
  const chosen = layout.flowView;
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
      className="relative flex h-full min-h-0 flex-col"
    >
      <FlowToolbar
        view={view}
        onView={setFlowView}
        sketch={graph.sketch === true}
        dimmed={props.dimmed === true}
        {...toolbarExtras(props)}
        layer={props.layer}
      />
      <FlowNotes graph={graph} notice={props.notice ?? null} />
      {props.overlay}
      <div {...props.focusKeys} className="min-h-0 flex-1 overflow-auto">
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
            emptyHint={t('workflowEditor.flow.emptyHint')}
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
    </section>
  );
}
