import { useEffect, useRef, useState } from 'react';
import { Folder, Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { WorkflowBuilderConversation } from '@remote-claude/contracts';

import { effortLabel } from '@/features/agent-settings';
import { useEngines, useLiveSession } from '@/features/session';
import { Button } from '@/shared/components/ui/button';
import { isAnswering } from '../hooks/useBuilderConversation';
import type { BuilderControl, StartOptions } from '../hooks/useBuilderConversation';
import type { BuilderSetup as Setup } from '../hooks/useBuilderSetup';
import type { WorkflowDocument } from '../hooks/useWorkflowDocument';
import type { BuilderDraft } from '../lib/builder-draft';
import type { ProposalControl } from '../hooks/useProposal';
import type { Ask } from '../lib/quick-asks';
import { useQueuedAsks } from '../hooks/useQueuedAsks';
import { BuilderComposer } from './BuilderComposer';
import { BuilderTranscript, QueuedAsks } from './BuilderTranscript';
import type { StepFocus } from './BuilderComposer';
import { EndedNotice, LiveWork, Reply, Status } from './BuilderLive';
import { BuilderProposal } from './BuilderProposal';
import { BuilderQuickAsks } from './BuilderQuickAsks';
import { EndConversation } from './EndConversation';
import { FindingsList } from './FindingsList';
import { BuilderSetup } from './BuilderSetup';

type Turn = WorkflowBuilderConversation['turns'][number];

/** What the column of the assistant needs of the editor. */
export interface BuilderPanelProps {
  readonly builder: BuilderControl;
  readonly setup: Setup;
  readonly document: WorkflowDocument;
  /** The last proposal, shared with the drawing (plan 41, B-08). */
  readonly proposal: ProposalControl;
  /** A request made ready by the problems of the text (plan 39, D-19). */
  readonly draft?: BuilderDraft | null;
  /** The step the next request is about (plan 41, B-10). */
  readonly focus?: StepFocus;
  /** Goes to a step of the workflow — from a finding of a review. */
  onSeeStep?(step: string): void;
  /** What the person should know of this conversation before its answers (plan 41, S-79). */
  readonly note?: string | null;
  /** The run whose failure the next conversation explains, and its first request (plan 41, B-14). */
  readonly about?: { readonly runId: string; readonly first: Ask } | undefined;
}

/** How the conversation starts: about the run that failed, with the request pressed — or plainly. */
function startOptions(
  about: BuilderPanelProps['about'],
  pressed: Ask | undefined,
  yaml: string,
): StartOptions | undefined {
  const ask = pressed ?? about?.first;
  if (ask === undefined) {
    return undefined;
  }
  return {
    ...(about === undefined ? {} : { purpose: 'diagnose', runId: about.runId }),
    first: { ask, yaml },
  };
}

/** A request the backend refused, as the box takes it back (plan 41, S-63). */
function givenBack(builder: BuilderControl): BuilderDraft | null {
  const { refused } = builder;
  return refused === null
    ? null
    : {
        text: refused.ask.prompt,
        attachments: refused.ask.attachments ?? [],
        nonce: refused.nonce,
      };
}

/** The request the box shows: the one refused, or the one made ready — whichever came last. */
function draftOf(builder: BuilderControl, draft: BuilderDraft | null): BuilderDraft | null {
  const back = givenBack(builder);
  return back !== null && back.nonce >= (draft?.nonce ?? 0) ? back : draft;
}

/**
 * The column of the assistant (plan 38, B-13; plan 39, B-18): the folder and the model before a
 * conversation — and the requests made ready, which open one (plan 41, S-55) —; then, in three strips,
 * its heading, the work of the agent live — as in the folders —, the answer and the proposal of the
 * last request, and the box of the next one.
 */
export function BuilderPanel(props: BuilderPanelProps): React.JSX.Element {
  const { builder, setup, document } = props;
  const { t } = useTranslation();
  const conversation = builder.conversation;
  if (builder.gone) {
    return (
      <div className="p-3">
        <EndedNotice message={t('workflowEditor.builder.gone')} onAgain={builder.end} />
      </div>
    );
  }
  if (builder.loading === true) {
    return (
      <p role="status" className="p-3 text-ui-sm text-muted-foreground">
        {t('workflowEditor.builder.loading')}
      </p>
    );
  }
  if (conversation === null) {
    return (
      <BuilderSetup
        setup={setup}
        opening={builder.opening}
        error={builder.error}
        onStart={(folder, first) => {
          const options = startOptions(props.about, first, document.text);
          if (options === undefined) {
            builder.start(folder, setup.agent);
          } else {
            builder.start(folder, setup.agent, options);
          }
        }}
      />
    );
  }
  return <ConversationColumn {...props} conversation={conversation} />;
}

/** The agent of the conversation: its engine, model and effort — "default" where none was chosen. */
function AgentLine({
  conversation,
}: {
  readonly conversation: WorkflowBuilderConversation;
}): React.JSX.Element {
  const { t } = useTranslation();
  const engines = useEngines();
  const fallback = t('workflowEditor.builder.defaultModel');
  const parts = [
    engines.nameOf(conversation.engine ?? null),
    conversation.model ?? fallback,
    conversation.effort == null ? fallback : effortLabel(t, conversation.effort),
  ];
  return (
    <span className="flex items-center gap-1 text-ui-xs text-muted-foreground">
      {parts.map((part, index) => (
        <span key={index} className="flex items-center gap-1">
          {index > 0 && <span aria-hidden className="size-1 rounded-full bg-muted-foreground" />}
          {part}
        </span>
      ))}
    </span>
  );
}

/** The heading of a conversation: the folder, the model, where it is, and "End" asked first (D-13). */
interface HeadingProps {
  readonly conversation: WorkflowBuilderConversation;
  onEnd(): void;
}

function Heading({ conversation, onEnd }: HeadingProps): React.JSX.Element {
  const [confirming, setConfirming] = useState(false);
  const { t } = useTranslation();
  return (
    <header className="flex flex-wrap items-center gap-2 border-b px-2 py-1.5">
      <Sparkles aria-hidden className="size-4 text-flow-agent" />
      <h3 className="text-ui font-ui-strong">{t('workflowEditor.builder.title')}</h3>
      <span
        className="flex min-w-0 items-center gap-1 text-ui-xs text-muted-foreground"
        title={conversation.workspace}
      >
        <Folder aria-hidden className="size-3.5 shrink-0" />
        <span className="truncate">{conversation.workspace.split('/').at(-1)}</span>
      </span>
      <AgentLine conversation={conversation} />
      {conversation.state !== 'ended' && (
        <Button
          variant="outline"
          size="sm"
          className="ml-auto"
          onClick={() => {
            setConfirming(true);
          }}
        >
          {t('workflowEditor.builder.end')}
        </Button>
      )}
      {confirming && (
        <EndConversation
          description={t('workflowEditor.builder.endDescription')}
          onKeep={() => {
            setConfirming(false);
          }}
          onEnd={() => {
            setConfirming(false);
            onEnd();
          }}
        />
      )}
    </header>
  );
}

/** What came of the last request: the reply, what a review found, and the proposal. */
function LastAnswer({
  turn,
  proposal,
  document,
  onSeeStep,
  onDescribe,
}: {
  readonly turn: Turn;
  readonly proposal: ProposalControl;
  readonly document: WorkflowDocument;
  onSeeStep(step: string): void;
  onDescribe(): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const answered = turn.status === 'answered';
  return (
    <div className="mt-3 flex flex-col gap-2">
      <Reply turn={turn} />
      {answered && turn.intent === 'review' && (
        <FindingsList findings={turn.findings ?? []} onSee={onSeeStep} />
      )}
      {answered && turn.intent === 'explain' && (
        <Button variant="outline" size="sm" className="self-start" onClick={onDescribe}>
          {t('workflowEditor.describe.use')}
        </Button>
      )}
      {proposal.proposal !== null && (
        <BuilderProposal proposal={proposal.proposal} control={proposal} document={document} />
      )}
    </div>
  );
}

/** The step of a request the backend refused goes back over the box, as its words do (plan 41, S-63). */
function useStepGivenBack(builder: BuilderControl, focus: StepFocus | undefined): void {
  const { refused } = builder;
  const latest = useRef(focus);
  useEffect(() => {
    latest.current = focus;
  });
  useEffect(() => {
    const step = refused?.ask.focus ?? null;
    if (step !== null) {
      latest.current?.set(step);
    }
  }, [refused]);
}

/** A conversation under way, in three strips. */
function ConversationColumn({
  conversation,
  builder,
  document,
  proposal,
  draft = null,
  focus,
  onSeeStep,
  note = null,
}: BuilderPanelProps & {
  readonly conversation: WorkflowBuilderConversation;
}): React.JSX.Element {
  const { t } = useTranslation();
  const live = useLiveSession(conversation.sessionId);
  const last = conversation.turns.at(-1);
  const answering = isAnswering(conversation);
  const waiting = answering || builder.sending;
  const send = (ask: Ask): void => {
    builder.send(ask, document.text);
  };
  const queue = useQueuedAsks(conversation, builder.sending, builder.error !== null, send);
  useStepGivenBack(builder, focus);
  return (
    <section
      aria-label={t('workflowEditor.builder.title')}
      className="flex h-full min-h-0 flex-col"
    >
      <Heading conversation={conversation} onEnd={builder.end} />
      {note !== null && (
        <p role="note" className="border-b px-3 py-1.5 text-ui-sm text-warning">
          {note}
        </p>
      )}
      <BuilderTranscript conversationId={conversation.id} className="p-3">
        <LiveWork conversation={conversation} live={live} />
        {last !== undefined && !answering && (
          <LastAnswer
            turn={last}
            proposal={proposal}
            document={document}
            onSeeStep={(step) => {
              onSeeStep?.(step);
            }}
            onDescribe={() => {
              send({ prompt: t('workflowEditor.describe.prompt'), intent: 'describe' });
            }}
          />
        )}
      </BuilderTranscript>
      <div className="flex flex-col gap-2 border-t p-2">
        <Status
          conversation={conversation}
          error={builder.error}
          onAgain={builder.end}
          live={live}
        />
        {conversation.state !== 'ended' && (
          <>
            {!waiting && <BuilderQuickAsks disabled={false} onAsk={send} />}
            <QueuedAsks queued={queue.queued} onRemove={queue.remove} />
            <BuilderComposer
              disabled={false}
              answering={answering}
              onSend={queue.submit}
              onStop={live.interrupt}
              draft={draftOf(builder, draft)}
              folder={conversation.workspace}
              {...(focus === undefined ? {} : { focus })}
            />
          </>
        )}
      </div>
    </section>
  );
}
