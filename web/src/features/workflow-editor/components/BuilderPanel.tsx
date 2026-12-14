import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowBuilderConversation } from '@remote-claude/contracts';

import { useEngines } from '@/features/session';
import { Button } from '@/shared/components/ui/button';
import { Markdown } from '@/shared/components/markdown/Markdown';
import { isAnswering } from '../hooks/useBuilderConversation';
import type { BuilderControl } from '../hooks/useBuilderConversation';
import type { BuilderSetup as Setup } from '../hooks/useBuilderSetup';
import type { WorkflowDocument } from '../hooks/useWorkflowDocument';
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

/** What the panel of the assistant needs of the editor. */
export interface BuilderPanelProps {
  readonly builder: BuilderControl;
  readonly setup: Setup;
  readonly document: WorkflowDocument;
}

/**
 * The tab "Assistente" of the editor (plan 38, B-13…B-15): the folder and the model before a
 * conversation; then the requests, the replies in Markdown, the proposal of the last turn as a diff,
 * where the conversation is, and the box of the next request.
 */
export function BuilderPanel({ builder, setup, document }: BuilderPanelProps): React.JSX.Element {
  const conversation = builder.conversation;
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
  return <Conversation conversation={conversation} builder={builder} document={document} />;
}

/** A conversation under way. */
function Conversation({
  conversation,
  builder,
  document,
}: {
  readonly conversation: WorkflowBuilderConversation;
  readonly builder: BuilderControl;
  readonly document: WorkflowDocument;
}): React.JSX.Element {
  const { t } = useTranslation();
  // The text each request carried — what "the text changed since" is measured against (S-74).
  const [sent, setSent] = useState<readonly string[]>([]);
  const last = conversation.turns.at(-1);
  return (
    <section aria-label={t('workflowEditor.builder.title')} className="flex flex-col gap-3 p-3">
      <ol className="flex flex-col gap-3">
        {conversation.turns.map((turn, at) => (
          <TurnItem
            key={turn.id}
            turn={turn}
            latest={turn === last}
            sentText={sent[at] ?? null}
            document={document}
          />
        ))}
      </ol>
      <Status conversation={conversation} error={builder.error} onAgain={builder.end} />
      {conversation.state !== 'ended' && (
        <BuilderComposer
          disabled={isAnswering(conversation) || builder.sending}
          onSend={(prompt) => {
            setSent([...sent, document.text]);
            builder.send(prompt, document.text);
          }}
          onEnd={builder.end}
        />
      )}
    </section>
  );
}

/** One request, and what came of it. */
function TurnItem({
  turn,
  latest,
  sentText,
  document,
}: {
  readonly turn: Turn;
  readonly latest: boolean;
  readonly sentText: string | null;
  readonly document: WorkflowDocument;
}): React.JSX.Element {
  const { t } = useTranslation();
  const agent = useEngines().nameOf(null);
  return (
    <li className="flex flex-col gap-2">
      <p className="self-end rounded-lg bg-muted px-3 py-2 text-ui-sm">
        <span className="sr-only">{t('workflowEditor.builder.you')}</span>
        {turn.prompt}
      </p>
      {turn.reply !== null && <Markdown source={turn.reply} className="text-ui-sm" />}
      {turn.failure !== null && (
        <p role="alert" className="text-ui-sm text-destructive">
          {t(turn.failure.messageKey, { ...turn.failure.params, agent })}
        </p>
      )}
      {latest && turn.proposal !== null && (
        <BuilderProposal proposal={turn.proposal} sentText={sentText} document={document} />
      )}
    </li>
  );
}

/** Where the conversation is: thinking, fixing, ended — or what refused (S-68, S-70, S-77). */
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
      <div role="status" className="flex flex-col items-start gap-2 text-ui-sm">
        <p>
          {t('workflowEditor.builder.ended', {
            reason: t(ENDED_KEYS[conversation.endedReason ?? 'closed'], { agent }),
          })}
        </p>
        <Button onClick={onAgain}>{t('workflowEditor.builder.again')}</Button>
      </div>
    );
  }
  if (conversation.state === 'thinking') {
    return <p role="status">{t('workflowEditor.builder.thinking', { agent })}</p>;
  }
  if (conversation.state === 'fixing') {
    return (
      <p role="status">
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
