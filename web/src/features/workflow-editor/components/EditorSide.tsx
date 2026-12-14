import { useTranslation } from 'react-i18next';
import type { WorkflowAction, WorkflowGraph } from '@remote-claude/contracts';

import { ActivationDialog } from '@/features/workflow';
import { Button } from '@/shared/components/ui/button';
import { DialogFrame } from '@/shared/components/DialogFrame';
import type { DryRunState } from '../hooks/useDryRun';
import type { EditorTools } from '../hooks/useEditorTools';
import type { SaveControl } from '../hooks/useSaveWorkflow';
import type { TextCheck } from '../hooks/useWorkflowValidation';
import type { WorkflowDocument } from '../hooks/useWorkflowDocument';
import type { BuilderControl } from '../hooks/useBuilderConversation';
import type { BuilderSetup } from '../hooks/useBuilderSetup';
import { ActionPalette } from './ActionPalette';
import { BuilderPanel } from './BuilderPanel';
import { DryRunPanel } from './DryRunPanel';
import { EditorTabs } from './EditorTabs';
import type { EditorTab } from './EditorTabs';
import { GoneDialog, SaveConflictDialog } from './SaveConflictDialog';
import { StepPanel } from './StepPanel';
import { nodeOfText } from '../lib/step-reading';
import { VersionHistory } from './VersionHistory';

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
  /** The conversation with the assistant — kept by the editor, so a tab switch keeps it (plan 38). */
  readonly builder: BuilderControl;
  readonly setup: BuilderSetup;
  onActivate(version: number): void;
  onRestored(version: number, text: string): void;
}

/**
 * The panel under the text (plan 36, B-15…B-21): the chosen step and its form, the palette, the test,
 * the history of versions and the assistant (plan 38) — one at a time.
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
    case 'palette':
      return <PaletteTab {...props} />;
    case 'test':
      return (
        <DryRunPanel
          inputs={props.check.outline?.inputs ?? []}
          test={props.test}
          onRun={(inputs) => {
            props.test.run(props.document.text, inputs);
          }}
        />
      );
    case 'builder':
      return <BuilderPanel builder={props.builder} setup={props.setup} document={props.document} />;
    case 'history':
      return (
        <VersionHistory
          workflowId={props.workflowId}
          onActivate={props.onActivate}
          onRestored={props.onRestored}
        />
      );
  }
}

/** The chosen step: what it is, its form and its ways out — drawn anew for each step. */
function StepTab(props: EditorSideProps): React.JSX.Element {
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
    />
  );
}

/** The palette: an action added after a step of the top, the new step chosen. */
function PaletteTab(props: EditorSideProps): React.JSX.Element {
  const steps = props.graph.nodes
    .filter((node) => node.lines !== null && node.group === null)
    .map((node) => node.id);
  return (
    <ActionPalette
      actions={props.actions}
      steps={steps}
      onAdd={(name, after) => {
        const added = props.tools.add(name, after);
        if (added !== null) {
          props.onSelect(added);
        }
      }}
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
