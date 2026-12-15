import { useState } from 'react';
import { Folder, Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { WorkflowBuilderConversation } from '@remote-claude/contracts';

import {
  Conversation as SessionConversation,
  useEngines,
  useLiveSession,
} from '@/features/session';
import type { ConversationProps } from '@/features/session';
import { DialogFrame } from '@/shared/components/DialogFrame';
import { Markdown } from '@/shared/components/markdown/Markdown';
import { Button } from '@/shared/components/ui/button';
import { isAnswering } from '../hooks/useBuilderConversation';
import type { BuilderControl } from '../hooks/useBuilderConversation';
import type { BuilderSetup as Setup } from '../hooks/useBuilderSetup';
import type { WorkflowDocument } from '../hooks/useWorkflowDocument';
import type { BuilderDraft } from '../lib/builder-draft';
import { placesOf } from '../lib/builder-prompts';
import { BuilderComposer } from './BuilderComposer';
import { BuilderProposal } from './BuilderProposal';
import { BuilderSetup } from './BuilderSetup';

type Turn = WorkflowBuilderConversation['turns'][number];

/** Why a conversation ended, in words — named in full for the check of the catalogues. */
const ENDED_KEYS: Readonly<Record<'closed' | 'idle' | 'failed', string>> = {
  closed: 'workflowEditor.builder.endedClosed',
  idle: 'workflowEditor.builder.endedIdle',
  failed: 'workflowEditor.builder.endedFailed',
};

/** The structured answer of the session: its card below says it (plan 39, D-12). */
const HIDDEN_KINDS: ReadonlySet<string> = new Set(['answer']);

/** What the column of the assistant needs of the editor. */
export interface BuilderPanelProps {
  readonly builder: BuilderControl;
  readonly setup: Setup;
  readonly document: WorkflowDocument;
  /** A request made ready by the problems of the text (plan 39, D-19). */
  readonly draft?: BuilderDraft | null;
}

/**
 * The column of the assistant (plan 38, B-13…B-15; plan 39, B-18): the folder and the model before a
 * conversation; then, in three strips, its heading, the work of the agent live — as in the folders —,
 * the answer and the proposal of the last request, and the box of the next one.
 */
export function BuilderPanel({
  builder,
  setup,
  document,
  draft = null,
}: BuilderPanelProps): React.JSX.Element {
  const { t } = useTranslation();
  const conversation = builder.conversation;
  if (builder.gone) {
    return (
      <div className="p-3">
        <EndedNotice message={t('workflowEditor.builder.gone')} onAgain={builder.end} />
      </div>
    );
  }
  if (conversation === null) {
    return (
      <BuilderSetup
        setup={setup}
        opening={builder.opening}
        error={builder.error}
        onStart={(folder) => {
          builder.start(folder, setup.model);
        }}
      />
    );
  }
  return (
    <ConversationColumn
      conversation={conversation}
      builder={builder}
      document={document}
      draft={draft}
    />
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
      <span className="text-ui-xs text-muted-foreground">
        {conversation.model ?? t('workflowEditor.builder.defaultModel')}
      </span>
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
        <DialogFrame
          open
          onClose={() => {
            setConfirming(false);
          }}
          title={t('workflowEditor.builder.endTitle')}
          description={t('workflowEditor.builder.endDescription')}
          footer={
            <>
              <Button
                variant="outline"
                onClick={() => {
                  setConfirming(false);
                }}
              >
                {t('workflowEditor.builder.keep')}
              </Button>
              <Button
                variant="destructive"
                onClick={() => {
                  setConfirming(false);
                  onEnd();
                }}
              >
                {t('workflowEditor.builder.end')}
              </Button>
            </>
          }
        />
      )}
    </header>
  );
}

/** What the agent said of a request, or why it failed — where a request's answer is drawn. */
function Reply({ turn }: { readonly turn: Turn }): React.JSX.Element | null {
  const { t } = useTranslation();
  const agent = useEngines().nameOf(null);
  return (
    <>
      {turn.reply !== null && (
        <div className="rounded-lg border bg-card p-2">
          <Markdown source={turn.reply} className="text-ui-sm" />
        </div>
      )}
      {turn.failure !== null && (
        <p role="alert" className="text-ui-sm text-destructive">
          {t(turn.failure.messageKey, { ...turn.failure.params, agent })}
        </p>
      )}
    </>
  );
}

/**
 * Each prompt of the session, drawn as what it was to the person (plan 39, D-11): a request — with the
 * answer of the one before above it —, a round of correction, or, when the conversation does not say,
 * the short line of a prompt of the editor; never the text the backend composed.
 */
function usePromptView(conversation: WorkflowBuilderConversation): ConversationProps['promptView'] {
  const { t } = useTranslation();
  const places = placesOf(conversation.turns);
  return (_message, ordinal) => {
    const place = places[ordinal];
    if (place === undefined) {
      return (
        <p className="text-center text-ui-xs text-muted-foreground">
          {t('workflowEditor.builder.editorPrompt')}
        </p>
      );
    }
    if (place.kind === 'correction') {
      return (
        <p className="text-center text-ui-xs text-warning">
          {t('workflowEditor.builder.fixing', { round: place.round, max: conversation.maxRounds })}
        </p>
      );
    }
    const before = conversation.turns[place.turn - 1];
    return (
      <div className="flex flex-col gap-2">
        {before !== undefined && <Reply turn={before} />}
        <p className="self-end rounded-lg bg-muted px-3 py-2 text-ui-sm">
          <span className="sr-only">{t('workflowEditor.builder.you')}</span>
          {conversation.turns[place.turn]?.prompt}
        </p>
      </div>
    );
  };
}

/** The work of the agent, live — the conversation of its session, as the folders draw it (D-10). */
function LiveWork({
  conversation,
  live,
}: {
  readonly conversation: WorkflowBuilderConversation;
  readonly live: ReturnType<typeof useLiveSession>;
}): React.JSX.Element {
  const promptView = usePromptView(conversation);
  return (
    <SessionConversation
      conversation={live}
      isPartial={false}
      folder={conversation.workspace}
      sessionId={conversation.sessionId}
      reference={live.conversation}
      promptView={promptView}
      hiddenKinds={HIDDEN_KINDS}
    />
  );
}

/** A conversation under way, in three strips. */
function ConversationColumn({
  conversation,
  builder,
  document,
  draft,
}: {
  readonly conversation: WorkflowBuilderConversation;
  readonly builder: BuilderControl;
  readonly document: WorkflowDocument;
  readonly draft: BuilderDraft | null;
}): React.JSX.Element {
  const { t } = useTranslation();
  const live = useLiveSession(conversation.sessionId);
  // The text each request carried — what "the text changed since" is measured against (S-74).
  const [sent, setSent] = useState<readonly string[]>([]);
  const last = conversation.turns.at(-1);
  const answering = isAnswering(conversation);
  return (
    <section
      aria-label={t('workflowEditor.builder.title')}
      className="flex h-full min-h-0 flex-col"
    >
      <Heading conversation={conversation} onEnd={builder.end} />
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
        <LiveWork conversation={conversation} live={live} />
        {last !== undefined && !answering && (
          <div className="mt-3 flex flex-col gap-2">
            <Reply turn={last} />
            {last.proposal !== null && (
              <BuilderProposal
                proposal={last.proposal}
                sentText={sent[conversation.turns.length - 1] ?? null}
                document={document}
              />
            )}
          </div>
        )}
      </div>
      <div className="flex flex-col gap-2 border-t p-2">
        <Status conversation={conversation} error={builder.error} onAgain={builder.end} />
        {conversation.state !== 'ended' && (
          <BuilderComposer
            disabled={answering || builder.sending}
            answering={answering}
            onSend={(prompt) => {
              setSent([...sent, document.text]);
              builder.send(prompt, document.text);
            }}
            onStop={live.interrupt}
            draft={draft}
          />
        )}
      </div>
    </section>
  );
}

/** The conversation is over — why, and "Start another". */
function EndedNotice(props: { readonly message: string; onAgain(): void }): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <div role="status" className="flex flex-col items-start gap-2 text-ui-sm">
      <p>{props.message}</p>
      <Button size="sm" onClick={props.onAgain}>
        {t('workflowEditor.builder.again')}
      </Button>
    </div>
  );
}

/** Where the conversation is: thinking, fixing, ended — or what refused (S-68, S-70, S-77, S-90). */
function Status({
  conversation,
  error,
  onAgain,
}: {
  readonly conversation: WorkflowBuilderConversation;
  readonly error: BuilderControl['error'];
  onAgain(): void;
}): React.JSX.Element | null {
  const { t } = useTranslation();
  const agent = useEngines().nameOf(null);
  if (conversation.state === 'ended') {
    return (
      <EndedNotice
        message={t('workflowEditor.builder.ended', {
          reason: t(ENDED_KEYS[conversation.endedReason ?? 'closed'], { agent }),
        })}
        onAgain={onAgain}
      />
    );
  }
  if (conversation.state === 'thinking') {
    return (
      <p role="status" className="text-ui-sm text-muted-foreground motion-safe:animate-pulse">
        {t('workflowEditor.builder.thinking', { agent })}
      </p>
    );
  }
  if (conversation.state === 'fixing') {
    return (
      <p role="status" className="text-ui-sm text-warning">
        {t('workflowEditor.builder.fixing', {
          round: conversation.round,
          max: conversation.maxRounds,
        })}
      </p>
    );
  }
  return error === null ? null : (
    <p role="alert" className="text-ui-sm text-destructive">
      {t(error.messageKey, { ...error.params, agent })}
    </p>
  );
}
