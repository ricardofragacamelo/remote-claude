import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowDetailPayload, WorkflowGraph, WorkflowIssue } from '@remote-claude/contracts';

import { useCodeEditorEngine } from '@/features/editor';
import type { CodeEditorEngine, CodeView } from '@/features/editor';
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
import { useWorkflowDocument } from '../hooks/useWorkflowDocument';
import type { WorkflowDocument } from '../hooks/useWorkflowDocument';
import { useWorkflowText } from '../hooks/useWorkflowText';
import type { TextCheck } from '../hooks/useWorkflowValidation';
import { useWorkflowValidation } from '../hooks/useWorkflowValidation';
import { holds, linesOf, nodeAtLine, nodeOfIssue } from '../lib/selection';
import { EditorTopBar } from './EditorTopBar';
import { ErrorList } from './ErrorList';
import { FlowPanel } from './FlowPanel';
import { NodePanel } from './NodePanel';
import { TextPane } from './TextPane';
import { TextNotice } from './TextNotice';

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

/** What the editor shares between its panes: the text, its check, the chosen node and the view. */
interface Editing {
  readonly document: WorkflowDocument;
  readonly check: TextCheck;
  readonly graph: WorkflowGraph;
  readonly selected: string | null;
  choose(id: string | null): void;
  go(issue: WorkflowIssue): void;
  setView(view: CodeView | null): void;
}

/**
 * The text and the drawing kept together (plan 36, B-10…B-13): the text is the source; the check of
 * the text redraws the canvas; choosing a node selects its lines, and moving the cursor into a step
 * chooses its node (S-58); the errors are markers on the text, marks on the nodes and a list (S-59).
 */
function useEditing(engine: CodeEditorEngine | null, workflow: WorkflowDetailPayload): Editing {
  const { t } = useTranslation();
  const document = useWorkflowDocument(engine, workflow.id, workflow.latest.source);
  const check = useWorkflowValidation(document.text, {
    graph: workflow.latest.graph ?? null,
    errors: workflow.latest.check.errors,
    valid: workflow.latest.check.valid,
  });
  const graph = useMemo(
    () => (check.graph === null ? EMPTY_GRAPH : wholeGraph(check.graph)),
    [check.graph],
  );
  const [selected, setSelected] = useState<string | null>(null);
  const [view, setView] = useState<CodeView | null>(null);

  useEffect(() => {
    document.model?.setMarkers(
      check.errors.flatMap((issue) =>
        issue.line === null
          ? []
          : [
              {
                line: issue.line,
                column: issue.column ?? 1,
                message: t(issue.messageKey, issue.params),
                severity: 'error' as const,
              },
            ],
      ),
    );
  }, [document.model, check.errors, t]);

  useEffect(() => {
    if (view === null) {
      return undefined;
    }
    return view.onCursorChange(() => {
      const line = view.position().line;
      // The cursor inside the node chosen keeps it — a choice in the drawing moves the cursor there.
      setSelected((current) =>
        holds(graph, current, line) ? current : (nodeAtLine(graph, line) ?? current),
      );
    });
  }, [view, graph]);

  const choose = useCallback(
    (id: string | null) => {
      setSelected(id);
      const range = linesOf(graph, id);
      if (range !== null) {
        view?.setSelection(range);
      }
    },
    [graph, view],
  );

  const go = useCallback(
    (issue: WorkflowIssue) => {
      if (issue.line !== null) {
        view?.setSelection({
          startLine: issue.line,
          startColumn: issue.column ?? 1,
          endLine: issue.line,
          endColumn: issue.column ?? 1,
        });
        view?.focus();
      }
      setSelected(nodeOfIssue(graph, issue));
    },
    [graph, view],
  );

  return { document, check, graph, selected, choose, go, setView };
}

/** The text pane: the editor, or why it is not there, with the notices of the text above it. */
function TextSlot({
  engine,
  error,
  retry,
  editing,
}: {
  readonly engine: CodeEditorEngine | null;
  readonly error: ReturnType<typeof useCodeEditorEngine>['error'];
  retry(): void;
  readonly editing: Editing;
}): React.JSX.Element {
  const { t } = useTranslation();
  if (error !== null) {
    return <ErrorState error={error} onRetry={retry} />;
  }
  if (engine === null || editing.document.model === null) {
    return (
      <p role="status" className="p-3 text-muted-foreground">
        {t('workflowEditor.text.loading')}
      </p>
    );
  }
  return (
    <div className="flex h-full min-h-0 flex-col">
      <TextNotice check={editing.check} />
      <div className="min-h-0 flex-1">
        <TextPane
          engine={engine}
          model={editing.document.model}
          readOnly={false}
          onView={editing.setView}
        />
      </div>
      <ErrorList errors={editing.check.errors} onGo={editing.go} />
    </div>
  );
}

/** The editor once the workflow is read. */
function EditorBody({
  workflow,
  onBack,
}: {
  readonly workflow: WorkflowDetailPayload;
  onBack(): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const catalog = useActionCatalog();
  const { engine, error, retry } = useCodeEditorEngine();
  const editing = useEditing(engine, workflow);
  useWorkflowText(engine, catalog.data?.actions ?? null);
  const { layout, columnsChanged, rowsChanged } = useEditorLayout(workflow.id);
  const chosen = editing.graph.nodes.find((node) => node.id === editing.selected) ?? null;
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
            workflowId={workflow.id}
            name={workflow.name}
            graph={editing.graph}
            selected={editing.selected}
            onSelect={editing.choose}
            dimmed={editing.check.stale !== null}
            onUndo={editing.document.undo}
            onRedo={editing.document.redo}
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
              <TextSlot engine={engine} error={error} retry={retry} editing={editing} />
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
  return <EditorBody workflow={detail.data} onBack={onBack} />;
}
