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
import { useQueuedAsks } from '../hooks/useQueuedAsks';
import { BuilderComposer } from './BuilderComposer';
import { EndedNotice, LiveWork, Reply, Status } from './BuilderLive';
import { BuilderTranscript, QueuedAsks } from './BuilderTranscript';
import { FolderAndAgent } from './BuilderSetup';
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
      <FolderAndAgent setup={setup} />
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
  // No text goes with a request: the conversation knows what it proposed (S-35).
  const queue = useQueuedAsks(conversation, builder.sending, builder.error !== null, (ask) => {
    builder.send(ask, '');
  });
  return (
    <div className="grid h-[70vh] min-h-0 gap-4 md:grid-cols-2">
      <section
        aria-label={t('workflowEditor.builder.title')}
        className="flex min-h-0 flex-col gap-2"
      >
        <BuilderTranscript conversationId={conversation.id} className="rounded-lg border p-2">
          <LiveWork conversation={conversation} live={live} />
          {last !== undefined && !answering && <Reply turn={last} />}
        </BuilderTranscript>
        <Status
          conversation={conversation}
          error={builder.error}
          onAgain={builder.end}
          live={live}
        />
        {conversation.state !== 'ended' && (
          <>
            <QueuedAsks queued={queue.queued} onRemove={queue.remove} />
            <BuilderComposer
              disabled={false}
              answering={answering}
              folder={conversation.workspace}
              onStop={live.interrupt}
              onSend={queue.submit}
            />
          </>
        )}
      </section>
      <section
        aria-label={t('workflowEditor.builder.proposal')}
        className="flex min-h-0 flex-col gap-2"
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
 * What the dialog holds: the wish before a conversation, the work during one — or, when the
 * conversation was lost (the backend restarted), why, and the way to start again with the wish kept.
 */
function DialogBody({
  builder,
  setup,
  wish,
  onWish,
}: {
  readonly wish: string;
  onWish(wish: string): void;
  readonly builder: BuilderControl;
  readonly setup: BuilderSetup;
}): React.JSX.Element {
  const { t } = useTranslation();
  if (builder.gone) {
    return <EndedNotice message={t('workflowEditor.builder.gone')} onAgain={builder.end} />;
  }
  return builder.conversation === null ? (
    <>
      <Wish setup={setup} wish={wish} onWish={onWish} />
      <ErrorLine error={builder.error} />
    </>
  ) : (
    <Work conversation={builder.conversation} builder={builder} />
  );
}

/** Whether the assistant is at work — never once the conversation was lost. */
function workingOf(builder: BuilderControl): boolean {
  return !builder.gone && (isAnswering(builder.conversation) || builder.opening || builder.sending);
}

/** "Write the workflow" before a conversation; "Create workflow" from its last proposal after. */
function MainAction({
  builder,
  setup,
  wish,
  blocked,
  onMake,
}: {
  readonly builder: BuilderControl;
  readonly setup: BuilderSetup;
  readonly wish: string;
  readonly blocked: boolean;
  onMake(conversation: string, yaml: string): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const { conversation } = builder;
  const { folder } = setup;
  if (conversation === null) {
    return (
      <Button
        disabled={folder === undefined || wish.trim() === '' || builder.opening}
        onClick={() => {
          builder.start(String(folder), setup.agent, {
            purpose: 'create',
            first: { ask: { prompt: wish.trim() }, yaml: '' },
          });
        }}
      >
        {t('workflowEditor.create.ask')}
      </Button>
    );
  }
  const proposal = proposedIn(conversation);
  return (
    <Button
      disabled={proposal === null || blocked || builder.gone}
      onClick={() => {
        onMake(conversation.id, String(proposal?.yaml));
      }}
    >
      {t('workflowEditor.create.make')}
    </Button>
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
  const working = workingOf(builder);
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
          <MainAction
            builder={builder}
            setup={setup}
            wish={wish}
            blocked={working || making}
            onMake={(id, yaml) => {
              void make(id, yaml);
            }}
          />
        </>
      }
    >
      <DialogBody builder={builder} setup={setup} wish={wish} onWish={setWish} />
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
