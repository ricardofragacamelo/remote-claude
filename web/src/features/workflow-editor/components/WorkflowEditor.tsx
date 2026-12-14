import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowDetailPayload, WorkflowGraph, WorkflowIssue } from '@remote-claude/contracts';

import { useCodeEditorEngine } from '@/features/editor';
import type { CodeEditorEngine, CodeView } from '@/features/editor';
import { useWorkflowFeed } from '@/features/workflow';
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
import { useBuilderConversation } from '../hooks/useBuilderConversation';
import { useBuilderSetup } from '../hooks/useBuilderSetup';
import { useDryRun } from '../hooks/useDryRun';
import type { DryRunState } from '../hooks/useDryRun';
import { useEditorTools } from '../hooks/useEditorTools';
import { useSaveWorkflow } from '../hooks/useSaveWorkflow';
import { EditorDialogs, EditorSide } from './EditorSide';
import type { EditorTab } from './EditorTabs';
import { LeaveGuard } from './LeaveGuard';
import { ResumeBanner } from './ResumeBanner';
import type { ResumeBannerProps, ResumeEditing } from './ResumeBanner';
import { SaveNotice } from './SaveNotice';
import { holds, linesOf, nodeAtLine, nodeOfIssue } from '../lib/selection';
import { EditorTopBar } from './EditorTopBar';
import { ErrorList } from './ErrorList';
import { FlowPanel } from './FlowPanel';
import { TextPane } from './TextPane';
import { TextNotice } from './TextNotice';

export interface WorkflowEditorProps {
  readonly workflowId: string;
  onBack(): void;
  /** Opens the editor of another workflow — the copy a conflict made (D-11, S-90). */
  onOpenWorkflow?(id: string): void;
  /** Asks before leaving with a change not saved — inside the router only (S-33). */
  readonly guard?: boolean;
  /** Editing to resume a run (plan 36, B-25): the run, and the way back to it. */
  readonly resuming?: ResumeEditing;
  onResume?(version: number): void;
  onGiveUp?(): void;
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
    outline: workflow.latest.check.outline,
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

/** What the editor does on its own: save, test, review an activation, rearrange (plan 36, F3). */
function useEditorActions(workflow: WorkflowDetailPayload, editing: Editing) {
  const save = useSaveWorkflow(workflow.id, workflow.latest.head.number);
  const test = useDryRun(workflow.id);
  const builder = useBuilderConversation(workflow.id);
  const setup = useBuilderSetup(workflow.id);
  const [tab, setTab] = useState<EditorTab>('step');
  const [activating, setActivating] = useState<number | 'latest' | null>(null);
  const [rearranging, setRearranging] = useState(false);
  const saveText = useCallback(async (): Promise<boolean> => {
    const saved = await save.save(editing.document.text, editing.document.dirty);
    if (saved !== null) {
      editing.document.saved();
    }
    return saved !== null || !editing.document.dirty;
  }, [save, editing.document]);
  return {
    save,
    test,
    builder,
    setup,
    tab,
    setTab,
    activating,
    setActivating,
    rearranging,
    setRearranging,
    saveText,
  };
}

/**
 * The copy a conflict made, opened (S-90): the text here is in it, so it counts as saved — leaving
 * asks nothing — and the copy opens once the editor says so, never twice.
 */
function useOpenCopy(
  document: WorkflowDocument,
  onOpenWorkflow: ((id: string) => void) | undefined,
): (id: string) => void {
  const [copied, setCopied] = useState<string | null>(null);
  const opened = useRef(false);
  useEffect(() => {
    if (copied !== null && !document.dirty && !opened.current) {
      opened.current = true;
      onOpenWorkflow?.(copied);
    }
  }, [copied, document.dirty, onOpenWorkflow]);
  return (id) => {
    document.saved();
    setCopied(id);
  };
}

/** The nodes and the links a test went through — what the canvas stands out (S-105). */
function walkedBy(graph: WorkflowGraph, test: DryRunState): ReadonlySet<string> {
  const result = test.result;
  if (result === null) {
    return new Set();
  }
  const pairs = new Set(result.edges);
  return new Set([
    ...result.path.map((step) => step.step),
    ...graph.edges.filter((edge) => pairs.has(`${edge.from}>${edge.to}`)).map((edge) => edge.id),
  ]);
}

/** The editor once the workflow is read. */
function EditorBody({
  workflow,
  onBack,
  onOpenWorkflow,
  guard,
  resume,
}: {
  readonly workflow: WorkflowDetailPayload;
  onBack(): void;
  onOpenWorkflow?(id: string): void;
  readonly guard: boolean;
  readonly resume: Omit<ResumeBannerProps, 'workflow' | 'dirty'> | null;
}): React.JSX.Element {
  const { t } = useTranslation();
  useWorkflowFeed();
  const catalog = useActionCatalog();
  const { engine, error, retry } = useCodeEditorEngine();
  const editing = useEditing(engine, workflow);
  const tools = useEditorTools(editing.document);
  const actions = useEditorActions(workflow, editing);
  const openCopy = useOpenCopy(editing.document, onOpenWorkflow);
  useWorkflowText(engine, catalog.data?.actions ?? null);
  const { layout, columnsChanged, rowsChanged } = useEditorLayout(workflow.id);
  const newer = workflow.latest.head.number > actions.save.base;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <EditorTopBar
        workflow={workflow}
        onBack={onBack}
        busy={actions.save.state.kind === 'saving'}
        onTest={() => {
          actions.setTab('test');
        }}
        onSave={() => {
          void actions.saveText();
        }}
        onSaveAndActivate={() => {
          void actions.saveText().then((saved) => {
            if (saved) {
              actions.setActivating('latest');
            }
          });
        }}
        activateBlocked={editing.check.valid ? null : t('workflowEditor.top.invalid')}
      />
      {resume !== null && (
        <ResumeBanner {...resume} workflow={workflow} dirty={editing.document.dirty} />
      )}
      <SaveNotice
        state={actions.save.state}
        newer={newer}
        onOpenNewer={() => {
          editing.document.reload(workflow.latest.source);
          actions.save.adopt(workflow.latest.head.number);
        }}
      />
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
            onRearrange={() => {
              actions.setRearranging(true);
            }}
            gestures={{
              onMoved: tools.move,
              onLinked: tools.link,
              onDropAction: (name) => {
                const added = tools.add(name, editing.selected);
                if (added !== null) {
                  editing.choose(added);
                }
              },
              highlighted: walkedBy(editing.graph, actions.test),
            }}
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
              <EditorSide
                workflowId={workflow.id}
                tab={actions.tab}
                onTab={actions.setTab}
                graph={editing.graph}
                selected={editing.selected}
                onSelect={editing.choose}
                actions={catalog.data?.actions ?? []}
                document={editing.document}
                check={editing.check}
                tools={tools}
                test={actions.test}
                builder={actions.builder}
                setup={actions.setup}
                onActivate={actions.setActivating}
                onRestored={(version, text) => {
                  editing.document.reload(text);
                  actions.save.adopt(version);
                }}
              />
            </ResizablePanel>
          </ResizablePanelGroup>
        </ResizablePanel>
      </ResizablePanelGroup>
      <EditorDialogs
        workflowId={workflow.id}
        save={actions.save}
        document={editing.document}
        activating={actions.activating}
        rearranging={actions.rearranging}
        onActivated={() => {
          actions.setActivating(null);
        }}
        onRearranged={(confirmed) => {
          actions.setRearranging(false);
          if (confirmed) {
            tools.rearrange();
          }
        }}
        onCopied={openCopy}
      />
      {guard && <LeaveGuard dirty={editing.document.dirty} onSave={actions.saveText} />}
    </div>
  );
}

/**
 * The editor of a workflow (plan 36, B-08; proposal §16.1): the canvas on the left; the text above
 * and the chosen node below, on the right; the panels resized and kept as the person left them. A
 * workflow that is not the person's — or not at all — is an error screen with its code, never an
 * empty editor (S-34).
 */
export function WorkflowEditor({
  workflowId,
  onBack,
  onOpenWorkflow,
  guard = false,
  resuming,
  onResume,
  onGiveUp,
}: WorkflowEditorProps): React.JSX.Element {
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
  return (
    <EditorBody
      workflow={detail.data}
      onBack={onBack}
      guard={guard}
      resume={
        resuming === undefined
          ? null
          : { resuming, onResume: onResume ?? onBack, onGiveUp: onGiveUp ?? onBack }
      }
      {...(onOpenWorkflow === undefined ? {} : { onOpenWorkflow })}
    />
  );
}
