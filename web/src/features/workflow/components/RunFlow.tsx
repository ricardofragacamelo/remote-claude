import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowRun, WorkflowRunFlowPayload } from '@remote-claude/contracts';

import { FlowCanvas, FlowLegend, FlowStepList, useRunGraph } from '@/features/workflow-flow';
import type { DrawnState } from '@/features/workflow-flow';
import { PressedChoice } from '@/shared/components/PressedChoice';
import { LoadStatus } from '@/shared/components/LoadStatus';
import type { RunControls } from '../hooks/useWorkflowRuns';
import { batchName } from '../lib/batches';
import { runRevision } from '../lib/run-revision';
import { FlowNodeRuns } from './FlowNodeRuns';
import type { RunFlowHandlers } from './FlowNodeRuns';
import { Choice } from './ResumePlace';

/** Where the drawing of a run stands: the node chosen and the batch drawn — what the address keeps. */
export interface FlowSpot {
  readonly node: string | null;
  readonly item: number | null;
}

export interface RunFlowProps extends RunFlowHandlers {
  readonly run: WorkflowRun;
  readonly controls: RunControls;
  readonly spot: FlowSpot;
  onSpot(spot: FlowSpot): void;
}

/**
 * The tab Flow of a run (plan 36, B-23; proposal §16.4): the version that ran, drawn, each node in its
 * state — colour, icon and word —, the edges walked with how many times, "is here" on the node the run
 * is at, read again as the record moves (S-116, S-117); the batch selector of a run with batches
 * (S-118); the node chosen beside it (B-24). A run the retention took says so (S-132).
 */
export function RunFlow(props: RunFlowProps): React.JSX.Element {
  const { t } = useTranslation();
  const drawing = useRunGraph(props.run.id, props.spot.item, runRevision(props.run));
  if (drawing.data === undefined) {
    return (
      <LoadStatus
        isLoading={drawing.error === null}
        error={drawing.error}
        loadingLabel={t('workflow.flow.loading')}
        onRetry={() => {
          void drawing.refetch();
        }}
      />
    );
  }
  return <DrawnRun {...props} drawn={drawing.data} />;
}

/** The canvas, or the list of steps that is its equal — the list first past the ceiling (D-07). */
type FlowView = 'canvas' | 'list';

function DrawnRun(
  props: RunFlowProps & { readonly drawn: WorkflowRunFlowPayload },
): React.JSX.Element {
  const { t } = useTranslation();
  const { drawn, spot, onSpot } = props;
  const [chosen, setView] = useState<FlowView | null>(null);
  const view = chosen ?? (drawn.graph.collapsed ? 'list' : 'canvas');
  const states = useMemo(
    () =>
      new Map<string, DrawnState>(
        drawn.states.map((state) => [state.node, { state: state.state, visits: state.visits }]),
      ),
    [drawn],
  );
  const walked = useMemo(
    () => new Map(drawn.edges.map((edge) => [edge.edge, edge.count])),
    [drawn],
  );
  const choose = (node: string | null): void => {
    onSpot({ node, item: spot.item });
  };
  return (
    <div className="flex flex-col gap-2 text-ui-sm">
      <FlowHead
        drawn={drawn}
        view={view}
        onView={setView}
        onItem={(item) => onSpot({ node: spot.node, item })}
      />
      <div className="grid gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="h-[28rem] min-h-0 overflow-auto rounded border">
          {view === 'canvas' ? (
            <FlowCanvas
              graph={drawn.graph}
              label={t('workflow.flow.label', {
                name: props.run.workflow.name,
                version: drawn.version,
              })}
              selected={spot.node}
              onSelect={choose}
              states={states}
              walked={walked}
              current={drawn.current}
            />
          ) : (
            <FlowStepList
              graph={drawn.graph}
              label={t('workflow.flow.listLabel')}
              selected={spot.node}
              onSelect={choose}
              states={states}
            />
          )}
        </div>
        <FlowNodeRuns
          run={props.run}
          drawn={drawn}
          node={spot.node}
          controls={props.controls}
          {...(props.onEditAndResume === undefined
            ? {}
            : { onEditAndResume: props.onEditAndResume })}
          {...(props.onOpenConversation === undefined
            ? {}
            : { onOpenConversation: props.onOpenConversation })}
        />
      </div>
      <FlowLegend withStates />
    </div>
  );
}

/** What the head of the drawing shows, and what it changes. */
interface FlowHeadProps {
  readonly drawn: WorkflowRunFlowPayload;
  readonly view: FlowView;
  onView(view: FlowView): void;
  onItem(item: number): void;
}

/** The version drawn, a run frozen, the batch drawn, and canvas or list. */
function FlowHead(props: FlowHeadProps): React.JSX.Element {
  const { drawn, view, onView, onItem } = props;
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-end gap-3">
      <span>{t('workflow.flow.version', { version: drawn.version })}</span>
      {drawn.imported && <span role="note">{t('workflow.flow.imported')}</span>}
      {drawn.items.length > 0 && (
        <Choice
          label={t('workflow.flow.batch')}
          value={String(drawn.item ?? '')}
          options={drawn.items.map(
            (item) =>
              [
                String(item.index),
                t('workflow.flow.batchOption', { loop: item.loop, batch: batchName(item) }),
              ] as const,
          )}
          onChange={(value) => {
            onItem(Number(value));
          }}
        />
      )}
      <PressedChoice<FlowView>
        label={t('workflow.flow.view')}
        value={view}
        options={[
          ['canvas', t('workflow.flow.canvas')],
          ['list', t('workflow.flow.list')],
        ]}
        onChange={onView}
        className="ml-auto"
      />
    </div>
  );
}
