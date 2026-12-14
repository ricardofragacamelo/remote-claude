import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowDetailPayload, WorkflowGraph } from '@remote-claude/contracts';

import { useCodeEditorEngine } from '@/features/editor';
import { wholeGraph } from '@/features/workflow-flow';
import { Button } from '@/shared/components/ui/button';
import { ErrorState } from '@/shared/components/ErrorState';
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from '@/shared/components/ui/resizable';
import { useActionCatalog, useEditedWorkflow } from '../hooks/useEditedWorkflow';
import { useEditorLayout } from '../hooks/useEditorLayout';
import { useWorkflowModel } from '../hooks/useWorkflowModel';
import { EditorTopBar } from './EditorTopBar';
import { FlowPanel } from './FlowPanel';
import { NodePanel } from './NodePanel';
import { TextPane } from './TextPane';

export interface WorkflowEditorProps {
  readonly workflowId: string;
  onBack(): void;
}

const EMPTY_GRAPH: WorkflowGraph = {
  nodes: [],
  edges: [],
  groups: [],
  width: 0,
  height: 0,
  layoutDegraded: false,
  collapsed: false,
};

/** The text of the workflow, once the editor and the model are there. */
function TextSlot({
  workflowId,
  source,
}: {
  readonly workflowId: string;
  readonly source: string;
}): React.JSX.Element {
  const { t } = useTranslation();
  const { engine, error, retry } = useCodeEditorEngine();
  const model = useWorkflowModel(engine, workflowId, source);
  if (error !== null) {
    return <ErrorState error={error} onRetry={retry} />;
  }
  if (engine === null || model === null) {
    return (
      <p role="status" className="p-3 text-muted-foreground">
        {t('workflowEditor.text.loading')}
      </p>
    );
  }
  return <TextPane engine={engine} model={model} readOnly />;
}

/** The editor once the workflow is read. */
function EditorBody({
  workflow,
  workflowId,
  onBack,
}: {
  readonly workflow: WorkflowDetailPayload;
  readonly workflowId: string;
  onBack(): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const catalog = useActionCatalog();
  const { layout, columnsChanged, rowsChanged } = useEditorLayout(workflowId);
  const [selected, setSelected] = useState<string | null>(null);
  const graph = useMemo(
    () => (workflow.latest.graph == null ? EMPTY_GRAPH : wholeGraph(workflow.latest.graph)),
    [workflow],
  );
  const chosen = graph.nodes.find((node) => node.id === selected) ?? null;
  const action = catalog.data?.actions.find((entry) => entry.action === chosen?.action) ?? null;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <EditorTopBar workflow={workflow} onBack={onBack} />
      <ResizablePanelGroup
        orientation="horizontal"
        className="min-h-0 flex-1"
        defaultLayout={layout.columns}
        onLayoutChanged={columnsChanged}
      >
        <ResizablePanel id="flow" minSize="25">
          <FlowPanel
            workflowId={workflowId}
            name={workflow.name}
            graph={graph}
            selected={selected}
            onSelect={setSelected}
          />
        </ResizablePanel>
        <ResizableHandle aria-label={t('workflowEditor.flow.resize')} />
        <ResizablePanel id="side" minSize="20">
          <ResizablePanelGroup
            orientation="vertical"
            defaultLayout={layout.rows}
            onLayoutChanged={rowsChanged}
          >
            <ResizablePanel id="text" minSize="15">
              <TextSlot workflowId={workflowId} source={workflow.latest.source} />
            </ResizablePanel>
            <ResizableHandle aria-label={t('workflowEditor.text.resize')} />
            <ResizablePanel id="node" minSize="15">
              <NodePanel node={chosen} action={action} />
            </ResizablePanel>
          </ResizablePanelGroup>
        </ResizablePanel>
      </ResizablePanelGroup>
    </div>
  );
}

/**
 * The editor of a workflow (plan 36, B-08; proposal §16.1): the canvas on the left; the text above
 * and the chosen node below, on the right; the panels resized and kept as the person left them. A
 * workflow that is not the person's — or not at all — is an error screen with its code, never an
 * empty editor (S-34).
 */
export function WorkflowEditor({ workflowId, onBack }: WorkflowEditorProps): React.JSX.Element {
  const { t } = useTranslation();
  const detail = useEditedWorkflow(workflowId);

  if (detail.error !== null) {
    return (
      <div className="flex flex-col items-start gap-3 p-6">
        <ErrorState error={detail.error} />
        <Button variant="outline" onClick={onBack}>
          {t('workflowEditor.top.back')}
        </Button>
      </div>
    );
  }
  if (detail.data === undefined) {
    return (
      <p role="status" className="p-6 text-muted-foreground">
        {t('workflowEditor.screen.loading')}
      </p>
    );
  }
  return <EditorBody workflow={detail.data} workflowId={workflowId} onBack={onBack} />;
}
