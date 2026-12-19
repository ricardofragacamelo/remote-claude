import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import type {
  WorkflowAction,
  WorkflowActionField,
  WorkflowDetailPayload,
  WorkflowGraph,
  WorkflowGraphNode,
  WorkflowIssue,
  WorkflowOutlineInputsItem,
} from '@remote-claude/contracts';

import { useCodeEditorEngine } from '@/features/editor';
import type { CodeEditorEngine, CodeView, TextMarker } from '@/features/editor';
import { useWorkflowFeed } from '@/features/workflow';
import { wholeGraph } from '@/features/workflow-flow';
import type { NodeMenuItem } from '@/features/workflow-flow';
import { Button } from '@/shared/components/ui/button';
import { ErrorState } from '@/shared/components/ErrorState';
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from '@/shared/components/ui/resizable';
import {
  useActionCatalog,
  useEditedWorkflow,
  useWorkflowPatterns,
} from '../hooks/useEditedWorkflow';
import { useCanvasEditing } from '../hooks/useCanvasEditing';
import { useImageExport } from '../hooks/useImageExport';
import { useWorkflowEditorCommands } from '../hooks/useWorkflowEditorCommands';
import { ConfigurationPanel, lineOfTop } from './ConfigurationPanel';
import { useFocusKeyContext } from '@/features/commands';
import type { FocusKeyContextProps } from '@/features/commands';
import { STEPS_FRAGMENT } from '../lib/document-gestures';
import { useEditorLayout } from '../hooks/useEditorLayout';
import type { EditorLayout } from '../hooks/useEditorLayout';
import { QUICK_ASKS } from '../lib/quick-asks';
import type { QuickAsk } from '../lib/quick-asks';
import { fixable, issueKey, problemsRequest } from '../lib/problems';
import { applyOperation } from '../lib/workflow-document';
import { useWorkflowDocument } from '../hooks/useWorkflowDocument';
import type { WorkflowDocument } from '../hooks/useWorkflowDocument';
import { useWorkflowText } from '../hooks/useWorkflowText';
import type { TextCheck } from '../hooks/useWorkflowValidation';
import { useWorkflowValidation } from '../hooks/useWorkflowValidation';
import { useEditorAssistant } from '../hooks/useEditorAssistant';
import type { AssistantEntry, EditorAssistant } from '../hooks/useEditorAssistant';
import { useDryRun } from '../hooks/useDryRun';
import { useTestCases } from '../hooks/useTestCases';
import { useWorkflowDraft } from '../hooks/useWorkflowDraft';
import { useEditorRun } from '../hooks/useEditorRun';
import { useFailureLayer } from '../hooks/useFailureLayer';
import type { EditorRun } from '../hooks/useEditorRun';
import { useActivations } from '../hooks/useVersionHistory';
import { useTemplateCompletion } from '../hooks/useTemplateCompletion';
import { useTestSetup } from '../hooks/useTestSetup';
import { exampleInputs } from '../lib/test-inputs';
import { EMPTY_GRAPH, stepIds } from '../lib/step-reading';
import type { DryRunState } from '../hooks/useDryRun';
import { useEditorTools } from '../hooks/useEditorTools';
import { useSaveWorkflow } from '../hooks/useSaveWorkflow';
import { EditorDialogs, EditorSide } from './EditorSide';
import type { EditorTab } from './EditorTabs';
import { LeaveGuard } from './LeaveGuard';
import { ResumeBanner } from './ResumeBanner';
import type { ResumeBannerProps, ResumeEditing } from './ResumeBanner';
import { SaveNotice } from './SaveNotice';
import { DraftBanner } from './DraftBanner';
import { RunForm, TestEstimate } from './RunForm';
import { RunMode } from './RunMode';
import { FailureLayerControls } from './FailureLayerControls';
import { RemoveStepFix } from './RemoveStepFix';
import { holds, linesOf, nodeAtLine, nodeOfIssue } from '../lib/selection';
import { ActionPalette } from './ActionPalette';
import { ActivationReview } from './ActivationReview';
import { BuilderPanel } from './BuilderPanel';
import { ProposalPreview } from './ProposalPreview';
import { EditorTopBar } from './EditorTopBar';
import type { EditorStatus } from './EditorTopBar';
import type { EditorTools } from '../hooks/useEditorTools';
import { ProblemsPanel } from './ProblemsPanel';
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
  /** What the assistant opens with, when another screen says (plan 41, F3). */
  readonly assistant?: AssistantEntry | null;
  /** The step chosen when the editor opens — the one a finding is in (plan 41, S-96). */
  readonly step?: string | null;
  /** A session of a run started from the editor, opened in the panel of its folder (plan 42, B-15). */
  onWatchSession?(session: { readonly id: string; readonly folder: string }): void;
}

/** What the editor shares between its panes: the text, its check, the chosen node and the view. */
interface Editing {
  readonly document: WorkflowDocument;
  readonly check: TextCheck;
  readonly graph: WorkflowGraph;
  readonly selected: string | null;
  choose(id: string | null): void;
  go(issue: WorkflowIssue): void;
  /** The text shown on [line] once its view is there — "Show in the text" of a field of the top. */
  showLine(line: number): void;
  setView(view: CodeView | null): void;
}

/** The markers of the problems, with the quick fix of each that has a certain correction (S-77). */
function markersOf(
  errors: readonly WorkflowIssue[],
  text: string,
  t: TFunction,
  severity: TextMarker['severity'] = 'error',
): TextMarker[] {
  return errors.flatMap((issue) => {
    if (issue.line === null) {
      return [];
    }
    const fixed =
      issue.fix !== undefined && fixable(issue)
        ? applyOperation(text, { kind: 'fix', fix: issue.fix })
        : null;
    return [
      {
        line: issue.line,
        column: issue.column ?? 1,
        message: t(issue.messageKey, issue.params),
        severity,
        ...(fixed?.kind === 'edited'
          ? { fix: { title: t('workflowEditor.problems.fix'), text: fixed.text } }
          : {}),
      },
    ];
  });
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
    warnings: workflow.latest.check.warnings,
    valid: workflow.latest.check.valid,
    outline: workflow.latest.check.outline,
  });
  const graph = useMemo(
    () => (check.graph === null ? EMPTY_GRAPH : wholeGraph(check.graph)),
    [check.graph],
  );
  const [selected, setSelected] = useState<string | null>(null);
  const [view, setView] = useState<CodeView | null>(null);
  // A line to show once the text is on screen — asked from the mode Configuration (plan 40, B-14).
  const lineAsked = useRef<number | null>(null);

  useEffect(() => {
    const value = document.model?.getValue() ?? '';
    // The warnings too, with the correction of each that has one (plan 42, B-14).
    document.model?.setMarkers([
      ...markersOf(check.errors, value, t),
      ...markersOf(check.warnings, value, t, 'warning'),
    ]);
  }, [document.model, check.errors, check.warnings, t]);

  // The text shown again — "Show in the text" — opens on the chosen step's lines (plan 39, S-70).
  const chosenNow = useRef({ graph, selected });
  useEffect(() => {
    chosenNow.current = { graph, selected };
  });
  useEffect(() => {
    const line = lineAsked.current;
    if (view !== null && line !== null) {
      lineAsked.current = null;
      view.setSelection({ startLine: line, startColumn: 1, endLine: line, endColumn: 1 });
      return;
    }
    const range =
      view === null ? null : linesOf(chosenNow.current.graph, chosenNow.current.selected);
    if (range !== null) {
      view?.setSelection(range);
    }
  }, [view]);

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

  const showLine = useCallback((line: number) => {
    lineAsked.current = line;
  }, []);

  return { document, check, graph, selected, choose, go, showLine, setView };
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
    </div>
  );
}

/** What the editor does on its own: save, test, review an activation, rearrange (plan 36, F3). */
function useEditorActions(workflow: WorkflowDetailPayload, editing: Editing) {
  const save = useSaveWorkflow(workflow.id, workflow.latest.head.number);
  const test = useDryRun(workflow.id);
  const setup = useTestSetup(stepIds(editing.graph));
  const cases = useTestCases(workflow.id);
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
    setup,
    cases,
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

/** The text once its model is there — `null` while the editor still loads. */
function loadedText(document: WorkflowDocument): string | null {
  return document.model === null ? null : document.text;
}

/** The way the last test went — `null` before a test answered. */
function pathOf(test: DryRunState): readonly string[] | null {
  return test.result?.path.map((each) => each.step) ?? null;
}

/** "Back to vN" of the bar: the version on before the active one, reviewed first (plan 42, B-21). */
function usePrevious(
  workflowId: string,
  review: (version: number) => void,
): { readonly version: number; onBack(): void } | null {
  const previous = useActivations(workflowId).data?.previous ?? null;
  return previous === null
    ? null
    : {
        version: previous,
        onBack: () => {
          review(previous);
        },
      };
}

/** The drawing — or, in the mode Run, the run started from the editor (plan 42, B-15). */
function RunSlot({
  run,
  drawing,
  onWatchSession,
}: {
  readonly run: EditorRun;
  readonly drawing: React.ReactNode;
  readonly onWatchSession: WorkflowEditorProps['onWatchSession'] | undefined;
}): React.JSX.Element {
  if (run.runId === null) {
    return <>{drawing}</>;
  }
  return (
    <RunMode
      runId={run.runId}
      onBack={run.leave}
      onWatchSession={onWatchSession ?? (() => undefined)}
    />
  );
}

/** The confirmation of a correction that removes a step, while one is asked (plan 42, D-05). */
function RemovalOfFix({
  issue,
  onDone,
  apply,
}: {
  readonly issue: WorkflowIssue | null;
  onDone(): void;
  apply(fix: NonNullable<WorkflowIssue['fix']>): unknown;
}): React.JSX.Element | null {
  const fix = issue?.fix;
  if (fix === undefined) {
    return null;
  }
  return (
    <RemoveStepFix
      step={fix.field}
      onConfirm={() => {
        apply(fix);
        onDone();
      }}
      onClose={onDone}
    />
  );
}

/** The steps a test failed on purpose — their own mark on the drawing (plan 42, S-72). */
function simulatedBy(test: DryRunState): ReadonlySet<string> {
  return new Set(
    (test.result?.path ?? []).filter((step) => step.simulated === true).map((step) => step.step),
  );
}

/**
 * "Test from here" and "Simulate a failure here" in the menu of a node (plan 42, B-11, S-70, S-71):
 * the test runs at once — with the inputs it ran with last, or the examples — and the panel opens.
 */
function testItems(
  id: string,
  context: {
    readonly t: TFunction;
    readonly actions: ReturnType<typeof useEditorActions>;
    readonly text: string;
    readonly inputs: readonly WorkflowOutlineInputsItem[];
    open(): void;
  },
): NodeMenuItem[] {
  const { t, actions, text } = context;
  const inputs = actions.test.asked?.inputs ?? exampleInputs(context.inputs);
  const show = (): void => {
    actions.setTab('test');
    context.open();
  };
  const failing = actions.setup.failures.includes(id)
    ? actions.setup.failures
    : [...actions.setup.failures, id];
  return [
    {
      key: 'testFrom',
      label: t('workflowEditor.test.fromHere'),
      onSelect: () => {
        actions.setup.begin(id);
        show();
        actions.test.run(text, { inputs, from: id, failures: actions.setup.failures });
      },
    },
    {
      key: 'simulateFailure',
      label: t('workflowEditor.test.failHere'),
      onSelect: () => {
        if (!actions.setup.failures.includes(id)) {
          actions.setup.toggle(id);
        }
        show();
        actions.test.run(text, { inputs, from: actions.setup.from, failures: failing });
      },
    },
  ];
}

/** The last step of the top in the text — where a step added with none chosen goes (S-56). */
function lastStep(graph: WorkflowGraph): string | null {
  const top = graph.nodes.filter((node) => node.lines !== null && node.group === null);
  return (
    top.reduce<WorkflowGraphNode | null>(
      (last, node) =>
        last === null || (node.lines?.start ?? 0) > (last.lines?.start ?? 0) ? node : last,
      null,
    )?.id ?? null
  );
}

/** Where a new step goes: after the chosen one when it is a step of the top, else after the last. */
function afterOf(graph: WorkflowGraph, selected: string | null): string | null {
  const chosen = graph.nodes.find((node) => node.id === selected);
  return chosen !== undefined && chosen.lines !== null && chosen.group === null
    ? chosen.id
    : lastStep(graph);
}

/** The assistant's column: the conversation of plan 38, with what its next request is about. */
function AssistantColumn({
  assistant,
  editing,
  onSeeStep,
}: {
  readonly assistant: EditorAssistant;
  readonly editing: Editing;
  onSeeStep(step: string): void;
}): React.JSX.Element {
  return (
    <div className="flex h-full min-h-0 flex-col overflow-y-auto border-l bg-sidebar">
      <BuilderPanel
        builder={assistant.builder}
        setup={assistant.setup}
        document={editing.document}
        proposal={assistant.proposal}
        draft={assistant.draft}
        focus={assistant.focus}
        note={assistant.note}
        about={assistant.about}
        onSeeStep={onSeeStep}
      />
    </div>
  );
}

/** The drawing: the proposal over it while its preview is open (plan 41, D-07), the text's own else. */
function Drawing({
  assistant,
  name,
  children,
}: {
  readonly assistant: EditorAssistant;
  readonly name: string;
  readonly children: React.ReactElement;
}): React.JSX.Element {
  const { proposal } = assistant;
  if (!proposal.previewing || proposal.diff === null || proposal.proposal === null) {
    return children;
  }
  return (
    <ProposalPreview
      name={name}
      diff={proposal.diff}
      valid={proposal.proposal.valid}
      errors={proposal.proposal.errors.length}
      onApply={proposal.apply}
      onDiscard={proposal.discard}
      onClose={() => {
        proposal.preview(false);
      }}
    />
  );
}

/** The preview closed by itself, the text having changed under it — said over the drawing (S-51). */
function lostPreview(assistant: EditorAssistant, t: TFunction): string | null {
  return assistant.proposal.previewLost ? t('workflowEditor.preview.lost') : null;
}

/** The step the editor opens on (plan 41, S-96): chosen once the drawing has it, and only once. */
function useOpeningStep(step: string | null, graph: WorkflowGraph, choose: (id: string) => void) {
  const opened = useRef(step === null);
  useEffect(() => {
    if (!opened.current && step !== null && graph.nodes.some((node) => node.id === step)) {
      opened.current = true;
      choose(step);
    }
  }, [step, graph, choose]);
}

/**
 * The columns of each mode (plan 39, D-05): the drawing — the palette, the canvas, the inspector —
 * or the text beside the drawing; the assistant to the right of either, when open. The columns of
 * each arrangement are kept on their own.
 */
/** What the focus mode shows alone: the drawing, the text or the form of the mode. */
function focusedOf(props: {
  readonly layout: EditorLayout;
  readonly drawing: React.ReactNode;
  readonly text: React.ReactNode;
  readonly config: React.ReactNode;
}): React.ReactNode {
  const modes = { design: props.drawing, text: props.text, config: props.config };
  return <div className="min-h-0 min-w-0 flex-1">{modes[props.layout.mode]}</div>;
}

/** The mode Configuration: the form, and the assistant beside it when it is open (plan 40, B-14). */
function ConfigColumns(props: {
  readonly layout: EditorLayout;
  readonly editorLayout: Pick<ReturnType<typeof useEditorLayout>, 'columnsChanged'>;
  readonly config: React.ReactNode;
  readonly assistant: React.ReactNode;
}): React.JSX.Element {
  const { t } = useTranslation();
  if (!props.layout.panels.assistant) {
    return <div className="flex min-h-0 min-w-0 flex-1">{props.config}</div>;
  }
  return (
    <ResizablePanelGroup
      key="config:assistant"
      orientation="horizontal"
      className="min-h-0 min-w-0 flex-1"
      defaultLayout={props.layout.columns}
      onLayoutChanged={props.editorLayout.columnsChanged}
    >
      <ResizablePanel id="config" minSize="40">
        {props.config}
      </ResizablePanel>
      <ResizableHandle aria-label={t('workflowEditor.builder.resize')} />
      <ResizablePanel id="assistant" minSize="18" defaultSize="28">
        {props.assistant}
      </ResizablePanel>
    </ResizablePanelGroup>
  );
}

function EditorColumns(props: {
  readonly layout: EditorLayout;
  readonly editorLayout: Pick<ReturnType<typeof useEditorLayout>, 'columnsChanged'>;
  readonly palette: React.ReactNode;
  readonly drawing: React.ReactNode;
  readonly inspector: React.ReactNode;
  readonly text: React.ReactNode;
  readonly assistant: React.ReactNode;
  readonly config: React.ReactNode;
}): React.JSX.Element {
  const { t } = useTranslation();
  const { layout } = props;
  if (layout.focus) {
    // The focus mode: the drawing, the text or the form alone, the columns hidden (plan 40, D-15).
    return <div className="flex min-h-0 flex-1">{focusedOf(props)}</div>;
  }
  if (layout.mode === 'config') {
    return <ConfigColumns {...props} />;
  }
  const design = layout.mode === 'design';
  // The two columns of the mode: what each holds, its size, and the words of the handle between.
  const columns = design
    ? {
        first: { id: 'flow', min: '30', node: props.drawing },
        second: { id: 'side', size: '30', node: props.inspector },
        handle: 'workflowEditor.flow.resize',
      }
    : {
        first: { id: 'text', min: '25', node: props.text },
        second: { id: 'flow', size: '45', node: props.drawing },
        handle: 'workflowEditor.text.resize',
      };
  return (
    <div className="flex min-h-0 flex-1">
      {design && (
        <div className={layout.panels.palette ? 'w-64 shrink-0' : 'w-12 shrink-0'}>
          {props.palette}
        </div>
      )}
      <ResizablePanelGroup
        key={`${layout.mode}:${String(layout.panels.assistant)}`}
        orientation="horizontal"
        className="min-h-0 min-w-0 flex-1"
        defaultLayout={layout.columns}
        onLayoutChanged={props.editorLayout.columnsChanged}
      >
        <ResizablePanel id={columns.first.id} minSize={columns.first.min}>
          {columns.first.node}
        </ResizablePanel>
        <ResizableHandle aria-label={t(columns.handle)} />
        <ResizablePanel id={columns.second.id} minSize="20" defaultSize={columns.second.size}>
          {columns.second.node}
        </ResizablePanel>
        {layout.panels.assistant && (
          <>
            <ResizableHandle aria-label={t('workflowEditor.builder.resize')} />
            <ResizablePanel id="assistant" minSize="18" defaultSize="28">
              {props.assistant}
            </ResizablePanel>
          </>
        )}
      </ResizablePanelGroup>
    </div>
  );
}

/**
 * What the editor does with its drawing and its commands (plan 40, B-16, B-18, B-19): the way the
 * drawing flows, an image of it, every certain correction at once, saving and activating — and all of
 * it in the palette of the app while the editor is open.
 */
function useDrawingControls(input: {
  readonly editing: Editing;
  readonly tools: EditorTools;
  readonly actions: ReturnType<typeof useEditorActions>;
  readonly workflow: WorkflowDetailPayload;
  readonly layout: EditorLayout;
  readonly editorLayout: ReturnType<typeof useEditorLayout>;
  /** "Run" from the editor, in the palette too (plan 42, B-15). */
  readonly run?: EditorRun;
  onNotice(message: string | null): void;
}) {
  const { editing, tools, actions, workflow, layout, editorLayout } = input;
  const exportImage = useImageExport({
    graph: editing.graph,
    name: workflow.name,
    version: workflow.latest.head.number,
    onFailed: input.onNotice,
  });
  const direction: 'down' | 'right' = editing.graph.direction === 'right' ? 'right' : 'down';
  const turn = (to: 'down' | 'right'): void => {
    tools.direct(to);
    // Places written by hand keep their spot in either way: the drawing offers to place them anew (D-05).
    if (editing.graph.nodes.some((node) => node.position.source === 'layout')) {
      actions.setRearranging(true);
    }
  };
  const fixAll = (): void => {
    tools.fixAll(editing.check.errors.filter(fixable).flatMap((issue) => issue.fix ?? []));
  };
  const saveAndActivate = (): void => {
    void actions.saveText().then((saved) => {
      if (saved) {
        actions.setActivating('latest');
      }
    });
  };
  useWorkflowEditorCommands({
    canUndo: editing.document.canUndo,
    canRedo: editing.document.canRedo,
    fixable: editing.check.errors.filter(fixable).length,
    mode: layout.mode,
    focus: layout.focus,
    save: () => {
      void actions.saveText();
    },
    saveAndActivate,
    run: () => {
      input.run?.ask();
    },
    canRun: input.run?.blocked === null,
    test: () => {
      editorLayout.setMode('design');
      actions.setTab('test');
    },
    setMode: editorLayout.setMode,
    undo: editing.document.undo,
    redo: editing.document.redo,
    fixAll,
    assistant: () => {
      editorLayout.togglePanel('assistant');
    },
    toggleFocus: () => {
      editorLayout.setFocus(!layout.focus);
    },
    turnDrawing: () => {
      turn(direction === 'right' ? 'down' : 'right');
    },
    exportImage: (format) => {
      void exportImage(format);
    },
  });
  return { direction, turn, exportImage, fixAll, saveAndActivate };
}

/** No action, and no field of the top, while the catalogue loads. */
const NO_ACTIONS: readonly WorkflowAction[] = [];
const NO_FIELDS: readonly WorkflowActionField[] = [];

/** The palette, with its tab of patterns, and the keys of the canvas live while it has the focus. */
function PaletteColumn(props: {
  readonly catalogue: readonly WorkflowAction[];
  readonly editing: Editing;
  readonly tools: EditorTools;
  readonly folded: boolean;
  onFold(): void;
  onAdd(action: WorkflowAction): void;
  readonly focusKeys: FocusKeyContextProps;
  onNotice(message: string | null): void;
}): React.JSX.Element {
  const patterns = useWorkflowPatterns();
  const { editing, tools } = props;
  return (
    <div {...props.focusKeys} className="h-full">
      <ActionPalette
        actions={props.catalogue}
        after={afterOf(editing.graph, editing.selected)}
        onAdd={props.onAdd}
        folded={props.folded}
        onFold={props.onFold}
        ready={editing.document.model !== null}
        patterns={{
          list: patterns.data?.patterns,
          failed: patterns.isError,
          onInsert: (pattern) => {
            const went = tools.paste(
              `${STEPS_FRAGMENT}\n${pattern.yaml}`,
              afterOf(editing.graph, editing.selected),
            );
            props.onNotice(went ? null : tools.lastRefusal());
          },
        }}
      />
    </div>
  );
}

/** The actions and the fields of the top, once read — the completion of the text has them too. */
function useCatalogue(engine: CodeEditorEngine | null) {
  const catalog = useActionCatalog();
  const catalogue = catalog.data?.actions ?? NO_ACTIONS;
  useWorkflowText(engine, catalog.data === undefined ? null : catalogue);
  return { catalogue, topFields: catalog.data?.top ?? NO_FIELDS };
}

/** The editor once the workflow is read. */
function EditorBody({
  workflow,
  onBack,
  onOpenWorkflow,
  guard,
  resume,
  entry,
  step,
  onWatchSession,
}: {
  readonly workflow: WorkflowDetailPayload;
  onBack(): void;
  onOpenWorkflow?(id: string): void;
  readonly onWatchSession: WorkflowEditorProps['onWatchSession'] | undefined;
  readonly guard: boolean;
  readonly resume: Omit<ResumeBannerProps, 'workflow' | 'dirty'> | null;
  readonly entry: AssistantEntry | null;
  readonly step: string | null;
}): React.JSX.Element {
  const { t } = useTranslation();
  useWorkflowFeed();
  const { engine, error, retry } = useCodeEditorEngine();
  const { catalogue, topFields } = useCatalogue(engine);
  const editing = useEditing(engine, workflow);
  const tools = useEditorTools(editing.document);
  const actions = useEditorActions(workflow, editing);
  const openCopy = useOpenCopy(editing.document, onOpenWorkflow);
  const editorLayout = useEditorLayout(workflow.id);
  const { layout } = editorLayout;
  const problems = useRef<HTMLElement>(null);
  const [canvasNotice, setCanvasNotice] = useState<string | null>(null);
  const [ignored, setIgnored] = useState<ReadonlySet<string>>(new Set());
  const [removing, setRemoving] = useState<WorkflowIssue | null>(null);
  const newer = workflow.latest.head.number > actions.save.base;
  const document = editing.document;
  // "Run" from the editor, and its mode (plan 42, B-15); "Back to vN" (B-21).
  const run = useEditorRun(workflow, document.dirty, actions.save.base);
  const previous = usePrevious(workflow.id, actions.setActivating);
  // The text not saved, kept by the browser (plan 42, B-13).
  const draft = useWorkflowDraft(
    workflow.id,
    loadedText(document),
    document.dirty,
    actions.save.base,
  );
  const assistant = useEditorAssistant({
    workflowId: workflow.id,
    version: workflow.latest.head.number,
    document,
    graph: editing.graph,
    entry,
    onOpen: () => {
      editorLayout.togglePanel('assistant', true);
    },
  });
  useOpeningStep(step, editing.graph, editing.choose);
  useTemplateCompletion(engine, editing.graph);
  // The shortcuts of the canvas live while the focus is in it or in the palette (plan 40, D-03).
  const focusKeys = useFocusKeyContext('workflowEditor');
  const canvas = useCanvasEditing({
    document,
    tools,
    graph: editing.graph,
    actions: catalogue,
    selected: editing.selected,
    choose: editing.choose,
    showText: (step) => {
      editing.choose(step);
      editorLayout.setMode('text');
    },
    focusPalette: () => {
      globalThis.document.querySelector<HTMLInputElement>('[data-palette-search]')?.focus();
    },
    extraItems: (id) => [
      {
        key: 'ask',
        label: t('workflowEditor.ask.about'),
        onSelect: () => {
          assistant.pointAt(id);
        },
      },
      ...testItems(id, {
        t,
        actions,
        text: document.text,
        inputs: editing.check.outline?.inputs ?? [],
        open: () => {
          editorLayout.setMode('design');
        },
      }),
    ],
    onNotice: setCanvasNotice,
  });
  const { direction, turn, exportImage, fixAll, saveAndActivate } = useDrawingControls({
    editing,
    tools,
    actions,
    workflow,
    layout,
    editorLayout,
    run,
    onNotice: setCanvasNotice,
  });

  const add = (action: WorkflowAction): void => {
    const added = tools.add(
      action.action,
      afterOf(editing.graph, editing.selected),
      action.starter,
    );
    if (added !== null) {
      editing.choose(added);
    }
  };
  // The warnings of good practice, the ones ignored in this session left out (plan 42, S-92).
  const warnings = editing.check.warnings.filter((issue) => !ignored.has(issueKey(issue)));
  const status: EditorStatus = {
    dirty: document.dirty,
    problems: editing.check.errors.length,
    warnings: warnings.length,
    canUndo: document.canUndo,
    canRedo: document.canRedo,
    onUndo: document.undo,
    onRedo: document.redo,
    onProblems: () => {
      editorLayout.togglePanel('problems', true);
      problems.current?.focus();
    },
  };
  /** The certain correction of one problem — from the problems or beside a field of the top. */
  const fixIssue = (issue: WorkflowIssue): void => {
    // Removing a step is asked first (plan 42, D-05).
    if (issue.fix?.kind === 'removeStep') {
      setRemoving(issue);
    } else if (issue.fix !== undefined) {
      tools.fix(issue.fix);
    }
  };
  const explain = (): void => {
    const ask = QUICK_ASKS.find((each) => each.id === 'explain') as QuickAsk;
    assistant.askNow({ prompt: t(ask.promptKey), intent: ask.intent });
  };
  /** Ask the assistant about one field — of a step, or of the top for `step` null. */
  const askAboutField = (step: string | null, path: string, label: string): void => {
    if (step === null) {
      editorLayout.togglePanel('assistant', true);
    } else {
      assistant.pointAt(step);
    }
    assistant.write(
      step === null
        ? t('workflowEditor.ask.topField', { field: label, path })
        : t('workflowEditor.ask.stepField', { field: label, path, step }),
    );
  };
  const askAssistant = (): void => {
    const words = (issue: WorkflowIssue): string => t(issue.messageKey, issue.params);
    assistant.write(
      problemsRequest(editing.check.errors, words, t('workflowEditor.problems.request')),
    );
    editorLayout.togglePanel('assistant', true);
  };
  /** A step shown in the drawing, whatever the mode: where a finding leads. */
  const seeStep = (id: string): void => {
    editorLayout.setMode('design');
    actions.setTab('step');
    canvas.choose(id);
  };
  // "Where it fails most" — off in the mode Run, where the run's own drawing takes its place (S-102).
  const failures = useFailureLayer(workflow.id, stepIds(editing.graph));
  const drawing = (
    <Drawing assistant={assistant} name={workflow.name}>
      <FlowPanel
        workflowId={workflow.id}
        name={workflow.name}
        layer={<FailureLayerControls layer={failures} />}
        graph={editing.graph}
        selected={editing.selected}
        onSelect={canvas.choose}
        dimmed={editing.check.stale !== null}
        focusKeys={focusKeys}
        notice={canvasNotice ?? lostPreview(assistant, t)}
        onUndo={document.undo}
        onRedo={document.redo}
        onRearrange={() => {
          actions.setRearranging(true);
        }}
        direction={{ value: direction, onChange: turn }}
        overlay={canvas.insertMenu}
        onExport={(format) => {
          void exportImage(format);
        }}
        gestures={{
          onMoved: tools.move,
          onLinked: tools.link,
          onDropAction: (name) => {
            const action = catalogue.find((entry) => entry.action === name);
            const added = tools.add(
              name,
              afterOf(editing.graph, editing.selected),
              action?.starter,
            );
            if (added !== null) {
              editing.choose(added);
            }
          },
          highlighted: walkedBy(editing.graph, actions.test),
          simulated: simulatedBy(actions.test),
          ...(failures.marks === undefined ? {} : { failures: failures.marks }),
          editing: canvas.editing,
        }}
      />
    </Drawing>
  );
  return (
    <div className="flex h-full min-h-0 flex-col">
      <EditorTopBar
        workflow={workflow}
        onBack={onBack}
        status={status}
        mode={layout.mode}
        onMode={editorLayout.setMode}
        assistant={layout.panels.assistant}
        onAssistant={() => {
          editorLayout.togglePanel('assistant');
        }}
        busy={actions.save.state.kind === 'saving'}
        onTest={() => {
          editorLayout.setMode('design');
          actions.setTab('test');
        }}
        onSave={() => {
          void actions.saveText();
        }}
        onSaveAndActivate={saveAndActivate}
        activateBlocked={editing.check.valid ? null : t('workflowEditor.top.invalid')}
        onExplain={explain}
        edits={{ state: document.history, onGo: document.go }}
        focus={{
          on: layout.focus,
          onToggle: () => {
            editorLayout.setFocus(!layout.focus);
          },
        }}
        run={{ blocked: run.blocked, onRun: run.ask }}
        previous={previous}
      />
      {run.asking && (
        <RunForm
          workflow={workflow}
          text={document.text}
          onStarted={run.started}
          onClose={run.dismiss}
        />
      )}
      {resume !== null && <ResumeBanner {...resume} workflow={workflow} dirty={document.dirty} />}
      <DraftBanner
        draft={draft}
        text={document.text}
        onRecover={(text) => {
          document.replace(text);
        }}
      />
      <SaveNotice
        state={actions.save.state}
        newer={newer}
        onOpenNewer={() => {
          document.reload(workflow.latest.source);
          actions.save.adopt(workflow.latest.head.number);
        }}
      />
      <EditorColumns
        layout={layout}
        editorLayout={editorLayout}
        palette={
          <PaletteColumn
            catalogue={catalogue}
            editing={editing}
            tools={tools}
            folded={!layout.panels.palette}
            onFold={() => {
              editorLayout.togglePanel('palette');
            }}
            onAdd={add}
            focusKeys={focusKeys}
            onNotice={setCanvasNotice}
          />
        }
        drawing={<RunSlot run={run} drawing={drawing} onWatchSession={onWatchSession} />}
        inspector={
          <EditorSide
            workflowId={workflow.id}
            name={workflow.name}
            schedule={workflow.schedule ?? null}
            tab={actions.tab}
            onTab={actions.setTab}
            graph={editing.graph}
            selected={editing.selected}
            onSelect={canvas.choose}
            actions={catalogue}
            document={document}
            check={editing.check}
            tools={tools}
            test={actions.test}
            setup={actions.setup}
            cases={actions.cases}
            estimate={
              <TestEstimate
                workflowId={workflow.id}
                text={document.text}
                path={pathOf(actions.test)}
              />
            }
            onActivate={actions.setActivating}
            onGoLine={(line) => {
              editorLayout.setMode('text');
              editing.showLine(line);
            }}
            onRestored={(version, text) => {
              document.reload(text);
              actions.save.adopt(version);
            }}
            onShowText={(step) => {
              editing.choose(step);
              editorLayout.setMode('text');
            }}
            onAsk={assistant.pointAt}
            onAskField={askAboutField}
            selection={editing.graph.nodes
              .filter((node) => canvas.selection.has(node.id))
              .map((node) => node.id)}
            onWrap={(steps, action) => {
              const group = tools.wrap(steps, action);
              if (group !== null) {
                canvas.choose(group);
              }
            }}
          />
        }
        text={<TextSlot engine={engine} error={error} retry={retry} editing={editing} />}
        assistant={<AssistantColumn assistant={assistant} editing={editing} onSeeStep={seeStep} />}
        config={
          <ConfigurationPanel
            fields={topFields}
            schedule={workflow.schedule ?? null}
            text={document.text}
            errors={editing.check.errors}
            onChange={tools.topField}
            onShowText={(field) => {
              editing.showLine(lineOfTop(document.text, field));
              editorLayout.setMode('text');
            }}
            onFix={fixIssue}
            onAskField={(path, label) => {
              askAboutField(null, path, label);
            }}
          />
        }
      />
      {!layout.focus && (
        <ProblemsPanel
          ref={problems}
          errors={editing.check.errors}
          graph={editing.graph}
          actions={catalogue}
          open={layout.panels.problems}
          onToggle={() => {
            editorLayout.togglePanel('problems');
          }}
          onGo={editing.go}
          onFix={fixIssue}
          onFixAll={fixAll}
          onAsk={askAssistant}
          ready={document.model !== null}
          warnings={warnings}
          onIgnore={(issue) => {
            setIgnored((current) => new Set([...current, issueKey(issue)]));
          }}
        />
      )}
      <RemovalOfFix
        issue={removing}
        onDone={() => {
          setRemoving(null);
        }}
        apply={tools.fix}
      />
      <EditorDialogs
        workflowId={workflow.id}
        name={workflow.name}
        save={actions.save}
        document={document}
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
        review={(about) => (
          <ActivationReview
            about={about}
            builder={assistant.builder}
            setup={assistant.setup}
            onSee={(id) => {
              actions.setActivating(null);
              seeStep(id);
            }}
          />
        )}
      />
      {guard && <LeaveGuard dirty={document.dirty} onSave={actions.saveText} />}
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
  assistant = null,
  step = null,
  onWatchSession,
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
      entry={assistant}
      step={step}
      resume={
        resuming === undefined
          ? null
          : { resuming, onResume: onResume ?? onBack, onGiveUp: onGiveUp ?? onBack }
      }
      {...(onOpenWorkflow === undefined ? {} : { onOpenWorkflow })}
      onWatchSession={onWatchSession}
    />
  );
}
