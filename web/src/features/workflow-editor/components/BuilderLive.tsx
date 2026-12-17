import { useTranslation } from 'react-i18next';
import type { WorkflowBuilderConversation } from '@remote-claude/contracts';

import {
  Conversation as SessionConversation,
  LiveWorking,
  useEngines,
  useLiveSession,
} from '@/features/session';
import type { ConversationProps } from '@/features/session';
import { Markdown } from '@/shared/components/markdown/Markdown';
import { Button } from '@/shared/components/ui/button';
import type { BuilderControl } from '../hooks/useBuilderConversation';
import { placesOf } from '../lib/builder-prompts';

type Turn = WorkflowBuilderConversation['turns'][number];

/** Why a conversation ended, in words — named in full for the check of the catalogues. */
const ENDED_KEYS: Readonly<Record<'closed' | 'idle' | 'failed', string>> = {
  closed: 'workflowEditor.builder.endedClosed',
  idle: 'workflowEditor.builder.endedIdle',
  failed: 'workflowEditor.builder.endedFailed',
};

/** The structured answer of the session: its card below says it (plan 39, D-12). */
const HIDDEN_KINDS: ReadonlySet<string> = new Set(['answer']);

/** What the agent said of a request, or why it failed — where a request's answer is drawn. */
export function Reply({ turn }: { readonly turn: Turn }): React.JSX.Element | null {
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
export function LiveWork({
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

/** The conversation is over — why, and "Start another". */
export function EndedNotice(props: {
  readonly message: string;
  onAgain(): void;
}): React.JSX.Element {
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
export function Status({
  conversation,
  error,
  onAgain,
  live,
}: {
  readonly conversation: WorkflowBuilderConversation;
  readonly error: BuilderControl['error'];
  onAgain(): void;
  /** The session at work: what it does now and for how long, under the state of the conversation. */
  readonly live?: ReturnType<typeof useLiveSession>;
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
    return live === undefined ? (
      <p role="status" className="text-ui-sm text-muted-foreground motion-safe:animate-pulse">
        {t('workflowEditor.builder.thinking', { agent })}
      </p>
    ) : (
      <div className="flex flex-col gap-0.5">
        <LiveWorking session={live} />
        <p role="status" className="text-ui-xs text-muted-foreground">
          {t('workflowEditor.builder.thinking', { agent })}
        </p>
      </div>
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
