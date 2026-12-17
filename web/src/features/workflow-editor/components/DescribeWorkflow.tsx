import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowBuilderConversation } from '@remote-claude/contracts';

import { useEngines, useLiveSession } from '@/features/session';
import { ErrorLine } from '@/features/workflow';
import { FlowCanvas, wholeGraph } from '@/features/workflow-flow';
import { DialogFrame } from '@/shared/components/DialogFrame';
import { Button } from '@/shared/components/ui/button';
import { isAnswering, useBuilderConversation } from '../hooks/useBuilderConversation';
import type { BuilderControl } from '../hooks/useBuilderConversation';
import { useBuilderSetup } from '../hooks/useBuilderSetup';
import type { BuilderSetup } from '../hooks/useBuilderSetup';
import { PROMPT_MAX } from '../lib/quick-asks';
import { useMakeWorkflow } from '../hooks/useMakeWorkflow';
import { BuilderComposer } from './BuilderComposer';
import { LiveWork, Reply, Status } from './BuilderLive';
import { FolderAndModel } from './BuilderSetup';
import { EndConversation } from './EndConversation';

/** Under which the folder chosen here is remembered — no workflow has this id. */
const NEW_WORKFLOW = 'new';

export interface DescribeWorkflowProps {
  /** The workflow was made: its editor, with the conversation to go on — `null` when it is gone. */
  onCreated(workflowId: string, conversation: string | null): void;
  onClose(): void;
}

/** The last text proposed in [conversation] — what "Create" makes; `null` until there is one. */
function proposedIn(conversation: WorkflowBuilderConversation | null) {
  return conversation?.turns.findLast((turn) => turn.proposal !== null)?.proposal ?? null;
}

/** Before the conversation: what is wanted, the folder to fit it to and the model. */
function Wish({
  setup,
  wish,
  onWish,
}: {
  readonly setup: BuilderSetup;
  readonly wish: string;
  onWish(wish: string): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <>
      <label className="flex flex-col gap-1 text-ui-sm">
        {t('workflowEditor.create.wish')}
        <textarea
          className="min-h-28 resize-y rounded-lg border border-border bg-background p-2 text-ui"
          value={wish}
          maxLength={PROMPT_MAX}
          placeholder={t('workflowEditor.builder.promptHint')}
          onChange={(event) => {
            onWish(event.target.value);
          }}
        />
      </label>
      <FolderAndModel setup={setup} />
    </>
  );
}

/** The conversation under way: the work of the agent and, beside it, what it proposes, drawn. */
function Work({
  conversation,
  builder,
}: {
  readonly conversation: WorkflowBuilderConversation;
  readonly builder: BuilderControl;
}): React.JSX.Element {
  const { t } = useTranslation();
  const live = useLiveSession(conversation.sessionId);
  const answering = isAnswering(conversation);
  const last = conversation.turns.at(-1);
  const proposal = proposedIn(conversation);
  return (
    <div className="grid min-h-0 gap-4 md:grid-cols-2">
      <section
        aria-label={t('workflowEditor.builder.title')}
        className="flex max-h-[60vh] min-h-0 flex-col gap-2"
      >
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <LiveWork conversation={conversation} live={live} />
          {last !== undefined && !answering && <Reply turn={last} />}
        </div>
        <Status conversation={conversation} error={builder.error} onAgain={builder.end} />
        {conversation.state !== 'ended' && (
          <BuilderComposer
            disabled={answering || builder.sending}
            answering={answering}
            folder={conversation.workspace}
            onStop={live.interrupt}
            onSend={(ask) => {
              // No text goes with it: the conversation knows what it proposed (S-35).
              builder.send(ask, '');
            }}
          />
        )}
      </section>
      <section
        aria-label={t('workflowEditor.builder.proposal')}
        className="flex min-h-64 flex-col gap-2"
      >
        {proposal === null ? (
          <p className="text-ui-sm text-muted-foreground">{t('workflowEditor.create.waiting')}</p>
        ) : (
          <>
            <p role="status" className="text-ui-sm font-medium">
              {proposal.valid
                ? t('workflowEditor.builder.valid')
                : t('workflowEditor.builder.invalid', { count: proposal.errors.length })}
            </p>
            {proposal.graph !== null && (
              <div className="min-h-64 flex-1 rounded-md border">
                <FlowCanvas
                  graph={wholeGraph(proposal.graph)}
                  label={t('workflowEditor.create.canvasLabel')}
                  selected={null}
                  onSelect={() => undefined}
                />
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}

/**
 * "Describe what I want" (plan 41, B-12; D-06): the person says what they want, the assistant writes a
 * whole workflow — its work live, its proposal drawn —, and "Create workflow" makes it and goes on in
 * its editor, with the conversation. Nothing is made before that click; closing ends the conversation.
 */
export function DescribeWorkflow({ onCreated, onClose }: DescribeWorkflowProps): React.JSX.Element {
  const { t } = useTranslation();
  const agent = useEngines().nameOf(null);
  const builder = useBuilderConversation(null);
  const setup = useBuilderSetup(NEW_WORKFLOW);
  const [wish, setWish] = useState('');
  const [closing, setClosing] = useState(false);
  const { make, making, error } = useMakeWorkflow(builder, onCreated);
  const { conversation } = builder;
  const proposal = proposedIn(conversation);
  const working = isAnswering(conversation) || builder.opening || builder.sending;
  const { folder } = setup;
  const close = (): void => {
    if (working) {
      setClosing(true);
    } else {
      onClose();
    }
  };
  return (
    <DialogFrame
      open
      wide
      onClose={close}
      title={t('workflowEditor.create.title')}
      description={t('workflowEditor.create.description', { agent })}
      footer={
        <>
          <Button variant="outline" disabled={making} onClick={close}>
            {t('workflow.create.cancel')}
          </Button>
          {conversation === null ? (
            <Button
              disabled={folder === undefined || wish.trim() === '' || builder.opening}
              onClick={() => {
                builder.start(String(folder), setup.model, {
                  purpose: 'create',
                  first: { ask: { prompt: wish.trim() }, yaml: '' },
                });
              }}
            >
              {t('workflowEditor.create.ask')}
            </Button>
          ) : (
            <Button
              disabled={proposal === null || working || making}
              onClick={() => {
                void make(conversation.id, String(proposal?.yaml));
              }}
            >
              {t('workflowEditor.create.make')}
            </Button>
          )}
        </>
      }
    >
      {conversation === null ? (
        <>
          <Wish setup={setup} wish={wish} onWish={setWish} />
          <ErrorLine error={builder.error} />
        </>
      ) : (
        <Work conversation={conversation} builder={builder} />
      )}
      <ErrorLine error={error} />
      {closing && (
        <EndConversation
          description={t('workflowEditor.create.closeDescription')}
          onKeep={() => {
            setClosing(false);
          }}
          onEnd={onClose}
        />
      )}
    </DialogFrame>
  );
}
