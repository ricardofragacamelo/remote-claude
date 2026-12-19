import { useTranslation } from 'react-i18next';
import type { WorkflowAction, WorkflowGraph, WorkflowSchedule } from '@remote-claude/contracts';

import { ActivationDialog } from '@/features/workflow';
import type { ActivationDialogProps } from '@/features/workflow';
import { Button } from '@/shared/components/ui/button';
import { DialogFrame } from '@/shared/components/DialogFrame';
import type { DryRunState } from '../hooks/useDryRun';
import type { TestCases } from '../hooks/useTestCases';
import type { TestSetup } from '../hooks/useTestSetup';
import { stepIds } from '../lib/step-reading';
import type { EditorTools } from '../hooks/useEditorTools';
import type { SaveControl } from '../hooks/useSaveWorkflow';
import type { TextCheck } from '../hooks/useWorkflowValidation';
import type { WorkflowDocument } from '../hooks/useWorkflowDocument';
import { DryRunPanel } from './DryRunPanel';
import { EditorTabs } from './EditorTabs';
import type { EditorTab } from './EditorTabs';
import { GoneDialog, SaveConflictDialog } from './SaveConflictDialog';
import { SelectionPanel } from './SelectionPanel';
import { StepPanel } from './StepPanel';
import { isRun } from '../lib/document-gestures';
import { nodeOfText } from '../lib/step-reading';
import { VersionHistory } from './VersionHistory';
import { ActivationDrawing } from './VersionCompare';
import { PermissionsPanel } from './PermissionsPanel';
import { useAgentDirectory } from '../hooks/useAgentDirectory';
import { sessionAgentLines } from '../lib/session-agents';

/** What the panel under the text needs of the editor. */
export interface EditorSideProps {
  readonly workflowId: string;
  readonly tab: EditorTab;
  onTab(tab: EditorTab): void;
  readonly graph: WorkflowGraph;
  readonly selected: string | null;
  onSelect(id: string | null): void;
  readonly actions: readonly WorkflowAction[];
  readonly document: WorkflowDocument;
  readonly check: TextCheck;
  readonly tools: EditorTools;
  readonly test: DryRunState;
  /** The name of the workflow — what the drawing of a comparison is called (plan 42, B-19). */
  readonly name: string;
  /** When the version on fires next, for the panel of permissions (plan 42, D-17). */
  readonly schedule?: WorkflowSchedule | null;
  /** The estimate of the way the last test went (plan 42, B-17). */
  readonly estimate?: React.ReactNode;
  /** Where the test begins and what fails in it (plan 42, B-11). */
  readonly setup: TestSetup;
  /** The test cases of the workflow (plan 42, B-12). */
  readonly cases: TestCases;
  onActivate(version: number): void;
  /** A line of the text a panel goes to — the mode Text, the line shown (plan 42, S-109). */
  onGoLine(line: number): void;
  /** "Show in the text": the text mode, the step's lines selected (plan 39, S-70). */
  onShowText(step: string): void;
  /** "Ask the assistant" about a step (plan 41, B-10). */
  onAsk(step: string): void;
  /** Ask the assistant about one field of a step. */
  onAskField?(step: string, path: string, label: string): void;
  onRestored(version: number, text: string): void;
  /** The steps chosen together on the canvas, in the order of the text (plan 40, B-09). */
  readonly selection?: readonly string[];
  onWrap?(steps: readonly string[], action: 'foreach' | 'repeat'): void;
}

/**
 * The inspector (plan 36, B-15…B-21; plan 39, B-15; D-14): the chosen step and its form, the test and
 * the history of versions — one at a time.
 */
export function EditorSide(props: EditorSideProps): React.JSX.Element {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <EditorTabs tab={props.tab} onTab={props.onTab} />
      <div className="min-h-0 flex-1 overflow-auto">
        <SideTab {...props} />
      </div>
    </div>
  );
}

/** The one tab shown. */
function SideTab(props: EditorSideProps): React.JSX.Element {
  switch (props.tab) {
    case 'step':
      return <StepTab {...props} />;
    case 'test':
      return (
        <DryRunPanel
          inputs={props.check.outline?.inputs ?? []}
          test={props.test}
          steps={stepIds(props.graph)}
          setup={props.setup}
          cases={props.cases}
          text={props.document.text}
          extra={props.estimate}
        />
      );
    case 'permissions':
      return (
        <PermissionsTab
          text={props.document.text}
          onGoLine={props.onGoLine}
          schedule={props.schedule ?? null}
        />
      );
    case 'history':
      return (
        <VersionHistory
          workflowId={props.workflowId}
          name={props.name}
          onActivate={props.onActivate}
          onRestored={props.onRestored}
        />
      );
  }
}

/** "Permissions": the panel, with the agents of the sessions of the text (plan 42, B-18). */
function PermissionsTab({
  text,
  onGoLine,
  schedule,
}: {
  readonly text: string;
  onGoLine(line: number): void;
  readonly schedule: WorkflowSchedule | null;
}): React.JSX.Element {
  const directory = useAgentDirectory(text);
  return (
    <PermissionsPanel
      text={text}
      agents={sessionAgentLines(text, directory)}
      onGoLine={onGoLine}
      schedule={schedule}
    />
  );
}

/** The chosen step: what it is, its form and its ways out — drawn anew for each step. */
function StepTab(props: EditorSideProps): React.JSX.Element {
  const many = props.selection ?? [];
  if (many.length > 1) {
    return (
      <SelectionPanel
        steps={many}
        run={isRun(props.document.text, many)}
        ready={props.document.model !== null}
        onRemove={() => {
          props.tools.removeMany(many);
          props.onSelect(null);
        }}
        onWrap={(action) => {
          props.onWrap?.(many, action);
        }}
      />
    );
  }
  const selected = props.selected;
  // A step the drawing has not caught up with — just added, its required fields empty — is read
  // from the text, so its form can fill them (B-15).
  const chosen =
    props.graph.nodes.find((node) => node.id === selected) ??
    (selected === null ? null : nodeOfText(props.document.text, selected, props.actions));
  const action = props.actions.find((entry) => entry.action === chosen?.action) ?? null;
  return (
    <StepPanel
      key={chosen?.id ?? ''}
      node={chosen}
      action={action}
      graph={props.graph}
      text={props.document.text}
      tools={props.tools}
      locked={props.check.stale === 'unreadable'}
      onRenamed={props.onSelect}
      onShowText={props.onShowText}
      onAsk={props.onAsk}
      errors={props.check.errors}
      onAskField={props.onAskField}
    />
  );
}

/** The dialogs of the editor: the conflict, the workflow gone, the activation, the rearrangement. */
export function EditorDialogs({
  workflowId,
  save,
  document,
  activating,
  rearranging,
  onActivated,
  onRearranged,
  onCopied,
  review,
  name,
}: {
  readonly workflowId: string;
  readonly save: SaveControl;
  readonly document: WorkflowDocument;
  /** The version under review, `latest` for the one just saved — `null` when none is. */
  readonly activating: number | 'latest' | null;
  readonly rearranging: boolean;
  onActivated(): void;
  onRearranged(confirmed: boolean): void;
  onCopied(id: string): void;
  /** The review of the assistant inside the review of an activation (plan 41, B-13). */
  readonly review: NonNullable<ActivationDialogProps['review']>;
  /** The name of the workflow, for the drawing of the change (plan 42, B-20). */
  readonly name: string;
}): React.JSX.Element {
  const { t } = useTranslation();
  const copy = (): void => {
    void save.copy(document.text).then((id) => {
      if (id !== null) {
        onCopied(id);
      }
    });
  };
  const state = save.state;
  return (
    <>
      {state.kind === 'conflict' && (
        <SaveConflictDialog
          current={state.current}
          saved={state.saved}
          mine={document.text}
          busy={false}
          onOverwrite={() => {
            void save.overwrite(document.text).then((saved) => {
              if (saved !== null) {
                document.saved();
              }
            });
          }}
          onDiscard={() => {
            document.reload(state.saved);
            save.adopt(state.current);
          }}
          onCopy={copy}
          onClose={save.dismiss}
        />
      )}
      {state.kind === 'gone' && <GoneDialog busy={false} onCopy={copy} onClose={save.dismiss} />}
      {activating !== null && (
        <ActivationDialog
          workflowId={workflowId}
          {...(activating === 'latest' ? {} : { version: activating })}
          review={review}
          drawing={({ before, after }) => (
            <ActivationDrawing workflowId={workflowId} pair={[before, after]} name={name} />
          )}
          onClose={onActivated}
        />
      )}
      {rearranging && (
        <DialogFrame
          open
          onClose={() => {
            onRearranged(false);
          }}
          title={t('workflowEditor.rearrange.title')}
          description={t('workflowEditor.rearrange.description')}
          footer={
            <>
              <Button
                variant="outline"
                onClick={() => {
                  onRearranged(false);
                }}
              >
                {t('workflowEditor.rearrange.cancel')}
              </Button>
              <Button
                onClick={() => {
                  onRearranged(true);
                }}
              >
                {t('workflowEditor.rearrange.confirm')}
              </Button>
            </>
          }
        />
      )}
    </>
  );
}
