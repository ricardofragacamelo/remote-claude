import { Sparkles, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type {
  WorkflowAction,
  WorkflowGraph,
  WorkflowGraphNode,
  WorkflowIssue,
} from '@remote-claude/contracts';

import { AccordionSection } from '@/shared/components/AccordionSection';
import { Button } from '@/shared/components/ui/button';
import { DialogFrame } from '@/shared/components/DialogFrame';
import type { EditorTools } from '../hooks/useEditorTools';
import { agentOf, topValues } from '../lib/workflow-agent';
import { useFieldContext } from '../hooks/useFieldContext';
import type { FieldContextSource } from '../hooks/useFieldContext';
import { inputNames, readStep, stepsBefore } from '../lib/step-reading';
import { NodeForm } from './NodeForm';
import type { NodeFormProps } from './NodeForm';
import { NodePanel } from './NodePanel';
import { StepExits } from './StepExits';
import { useDataScope } from '../hooks/useDataScope';
import { clientOptions, optionsOf } from '../lib/scope-options';
import { DataPanel } from './DataPanel';
import { InsertionProvider } from './fields/value-insertion';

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
  /** Ask the assistant about one field of the step, by its path and its label. */
  readonly onAskField?: ((step: string, path: string, label: string) => void) | undefined;
  /** What the validator says of the workflow — each problem of this step shown at its field. */
  readonly errors?: readonly WorkflowIssue[];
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
/** "Where it goes": the links of the step and their conditions, in an accordion of its own. */
function ExitsSection({
  step,
  children,
}: {
  readonly step: string;
  readonly children: React.ReactNode;
}): React.JSX.Element {
  const { t } = useTranslation();
  const [open, setOpen] = useState(true);
  return (
    <AccordionSection
      open={open}
      onToggle={() => {
        setOpen(!open);
      }}
      title={t('workflowEditor.exits.title', { step })}
      summary={t('workflowEditor.exits.help')}
    >
      <div className="p-3">{children}</div>
    </AccordionSection>
  );
}

/** The form of a step with the context its fields need. */
function StepForm({
  source,
  ...props
}: Omit<NodeFormProps, 'context'> & { readonly source: FieldContextSource }): React.JSX.Element {
  const context = useFieldContext(source);
  return <NodeForm {...props} context={context} />;
}

/** The editing of a step that reads: its form, where it goes, and removing it. */
function StepEditing({
  panel,
  node,
  action,
  reading,
}: {
  readonly panel: StepPanelProps;
  readonly node: WorkflowGraphNode;
  readonly action: WorkflowAction;
  readonly reading: NonNullable<ReturnType<typeof readStep>>;
}): React.JSX.Element {
  const { t } = useTranslation();
  const { tools } = panel;
  const scope = useDataScope(panel.text, node.id, !panel.locked);
  const options = scope.items === null ? null : optionsOf(scope.items, t);
  const before = stepsBefore(panel.graph, node.id);
  const inputs = inputNames(panel.text);
  return (
    <InsertionProvider>
      <StepForm
        step={node.id}
        action={action}
        values={reading.fields}
        source={{
          step: node.id,
          before,
          inputs,
          options,
          steps: panel.graph.nodes
            .filter((each) => !each.id.startsWith('$'))
            .map((each) => each.id),
          capabilities: node.capabilities,
          engine: typeof reading.fields['engine'] === 'string' ? reading.fields['engine'] : null,
          workflow: agentOf(topValues(panel.text)),
          inherits: 'all',
          errors: panel.errors ?? [],
          ...(panel.onAskField === undefined
            ? {}
            : {
                onAsk: (path: string, label: string) => {
                  panel.onAskField?.(node.id, path, label);
                },
              }),
        }}
        onChange={(field, value) => {
          tools.field(node.id, field, value);
        }}
        onRename={(name) => {
          if (tools.rename(node.id, name)) {
            panel.onRenamed(name);
          }
        }}
      />
      <DataPanel scope={scope} options={options ?? clientOptions(before, inputs)} />
      <ExitsSection step={node.id}>
        <StepExits
          step={node.id}
          exits={reading.exits}
          targets={panel.graph.nodes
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
      </ExitsSection>
      <Button
        variant="outline"
        className="self-start border-destructive/40 text-destructive hover:bg-destructive/10"
        onClick={() => {
          tools.remove(node.id);
        }}
      >
        <Trash2 className="size-4" aria-hidden />
        {t('workflowEditor.remove.action', { step: node.id })}
      </Button>
    </InsertionProvider>
  );
}

export function StepPanel(props: StepPanelProps): React.JSX.Element {
  const { node, action, tools } = props;
  const reading = node === null ? null : readStep(props.text, node.id);
  const editable = !props.locked && node !== null && action !== null && reading !== null;
  return (
    <div className="flex flex-col gap-3 p-3">
      <NodePanel node={node} action={action} />
      {node !== null && node.lines !== null && <StepActions {...props} step={node.id} />}
      {editable && <StepEditing panel={props} node={node} action={action} reading={reading} />}
      <RemovalDialog tools={tools} />
    </div>
  );
}
