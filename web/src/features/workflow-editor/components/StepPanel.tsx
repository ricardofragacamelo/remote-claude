import { Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { WorkflowAction, WorkflowGraph, WorkflowGraphNode } from '@remote-claude/contracts';

import { Button } from '@/shared/components/ui/button';
import { DialogFrame } from '@/shared/components/DialogFrame';
import type { EditorTools } from '../hooks/useEditorTools';
import { inputNames, readStep, stepsBefore } from '../lib/step-reading';
import { NodeForm } from './NodeForm';
import { NodePanel } from './NodePanel';
import { StepExits } from './StepExits';

export interface StepPanelProps {
  readonly node: WorkflowGraphNode | null;
  readonly action: WorkflowAction | null;
  readonly graph: WorkflowGraph;
  readonly text: string;
  readonly tools: EditorTools;
  /** The text does not read: nothing is edited from here (S-63). */
  readonly locked: boolean;
  onRenamed(name: string): void;
  /** "Show in the text" (plan 39, S-70). */
  onShowText?(step: string): void;
  /** "Ask the assistant" about the step (plan 41, B-10). */
  onAsk?(step: string): void;
}

/** Asks before removing a step others point at, naming them (S-53). */
function RemovalDialog({ tools }: { readonly tools: EditorTools }): React.JSX.Element | null {
  const { t } = useTranslation();
  const removal = tools.removal;
  if (removal === null) {
    return null;
  }
  return (
    <DialogFrame
      open
      onClose={tools.cancelRemoval}
      title={t('workflowEditor.remove.title', { step: removal.step })}
      description={t('workflowEditor.remove.description', { steps: removal.references.join(', ') })}
      footer={
        <>
          <Button variant="outline" onClick={tools.cancelRemoval}>
            {t('workflowEditor.remove.keep')}
          </Button>
          <Button variant="destructive" onClick={tools.confirmRemoval}>
            {t('workflowEditor.remove.confirm')}
          </Button>
        </>
      }
    />
  );
}

/** What is done from a step besides its form: its lines in the text, and asking about it. */
function StepActions({
  step,
  onShowText,
  onAsk,
}: Pick<StepPanelProps, 'onShowText' | 'onAsk'> & { readonly step: string }): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap gap-2">
      {onShowText !== undefined && (
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            onShowText(step);
          }}
        >
          {t('workflowEditor.node.showText')}
        </Button>
      )}
      {onAsk !== undefined && (
        <Button
          variant="outline"
          size="sm"
          className="gap-1.5"
          onClick={() => {
            onAsk(step);
          }}
        >
          <Sparkles aria-hidden className="size-3.5" />
          {t('workflowEditor.ask.about')}
        </Button>
      )}
    </div>
  );
}

/**
 * The chosen step (plan 36, B-15, B-16): what it is, the form of its action, where it goes, and
 * "remove". A reserved node — the trigger, the end — is described, never edited.
 */
export function StepPanel(props: StepPanelProps): React.JSX.Element {
  const { t } = useTranslation();
  const { node, action, tools } = props;
  const reading = node === null ? null : readStep(props.text, node.id);
  const editable = !props.locked && node !== null && action !== null && reading !== null;
  return (
    <div className="flex flex-col gap-3 p-3">
      <NodePanel node={node} action={action} />
      {node !== null && node.lines !== null && <StepActions {...props} step={node.id} />}
      {editable && (
        <>
          <NodeForm
            step={node.id}
            action={action}
            values={reading.fields}
            before={stepsBefore(props.graph, node.id)}
            inputs={inputNames(props.text)}
            capabilities={node.capabilities}
            engine={typeof reading.fields['engine'] === 'string' ? reading.fields['engine'] : null}
            onChange={(field, value) => {
              tools.field(node.id, field, value);
            }}
            onRename={(name) => {
              if (tools.rename(node.id, name)) {
                props.onRenamed(name);
              }
            }}
          />
          <StepExits
            step={node.id}
            exits={reading.exits}
            targets={props.graph.nodes
              .filter((each) => !each.id.startsWith('$'))
              .map((each) => each.id)}
            refusal={tools.refusal}
            askVisits={tools.askVisits === node.id}
            onLink={(to) => {
              tools.link(node.id, to);
            }}
            onUnlink={(to) => {
              tools.unlink(node.id, to);
            }}
            onCondition={(branch, when) => {
              tools.condition(node.id, branch, when);
            }}
            onVisits={(visits) => {
              tools.loopWith(node.id, visits);
            }}
          />
          <Button
            variant="destructive"
            onClick={() => {
              tools.remove(node.id);
            }}
          >
            {t('workflowEditor.remove.action', { step: node.id })}
          </Button>
        </>
      )}
      <RemovalDialog tools={tools} />
    </div>
  );
}
