import { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { useConversationFollow } from '../hooks/useConversationFollow';
import { useConversationHistory } from '../hooks/useConversationHistory';
import type { ConversationHistory } from '../hooks/useConversationHistory';
import { useResumeSession } from '../hooks/useResumeSession';
import { useToolReveal } from '../hooks/useToolReveal';
import type { ResumeControl } from '../hooks/useResumeSession';
import type { ConversationSummary } from '../types/history';
import { useScrollKeeper } from '../hooks/useScrollKeeper';
import { capabilitiesIn, ifCan } from '../lib/capabilities';
import { useKnownEngines } from '../hooks/useEngines';
import { conversationTabKey } from '../store/agent-panel.store';
import { TaskStrip } from './composer/TaskStrip';
import { Conversation } from './Conversation';
import { ChatFrame } from './frame/ChatFrame';
import { FollowRefusal, NewerPill, WorkingElsewhere } from './ReaderFollow';
import { ForkDialog } from './sessions/ForkDialog';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { IconButton } from '@/shared/components/IconButton';
import { LoadMore } from '@/shared/components/LoadMore';
import { Button } from '@/shared/components/ui/button';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { useStableConversation } from '@/shared/hooks/useStableConversation';
import type { ConversationRef } from '@/shared/lib/conversation';

/** `folder`, or `undefined` for the one default that means "none" — never sent as a hint. */
function hintOf(folder: string): string | undefined {
  return folder === '' ? undefined : folder;
}

export interface ConversationReaderProps {
  /** The conversation the panel reads — its engine, and its id in that engine's store. */
  readonly conversation: ConversationRef;

  /**
   * Called with the live session a resume became. Stable across renders, and the workbench's to act
   * on: the panel shows that session from then on.
   */
  onResumed(sessionId: string): void;

  /** The panel stops reading it. */
  onClose(): void;

  /** The folder of the tab whose panel reads it — where its scroll is kept (plan 09, B-05). */
  readonly folder?: string;
}

/**
 * One conversation of the history, read in the panel of its folder tab — and the way to continue it
 * (plan 08, B-10 and B-12). It was the history screen of plan 04, whose route plan 06 removed; it
 * lives in the panel now, beside the explorer and the editor.
 *
 * The four states are the first page's; after it, "load earlier" reaches back a page at a time and
 * a failure there leaves what is already on screen, with the reason beside the button. The page is
 * read-only by construction: the transcript is the agent's file, shared with the editor, and
 * nothing here writes to it.
 *
 * A conversation begun elsewhere continues **under a new id**, and the screen says so before the
 * button is pressed: the editor will not see what is answered here. The promise is editor → phone,
 * and it was only ever that one ([D-04](../../../../../docs/plans/04-transcript-and-resume/decisions.md)).
 *
 * In the frame of the panel (plan 09, B-05), the way to continue it stays under the conversation, as
 * the box of a session does.
 *
 * While it is on screen it is **followed** (plan 22, B-23): what the other client writes is added at
 * the end, followed when the person is there and counted as "N new" when they scrolled up; the note
 * that it is active elsewhere and "working in another client…" come and go with it. Continuing it lets
 * go of the subscription first, before it becomes a live session.
 *
 * It imports hooks, and nothing else: no service, no `api.ts`.
 */
export function ConversationReader({
  conversation: asked,
  onResumed,
  onClose,
  folder = '',
}: ConversationReaderProps): React.JSX.Element {
  const { t } = useTranslation();
  const read = useStableConversation(asked);
  const history = useConversationHistory(read, hintOf(folder));
  const { summary, conversation } = history;
  const keeper = useScrollKeeper(folder, conversationTabKey(read));
  const title =
    summary === null || summary.summary === '' ? t('history.screen.title') : summary.summary;

  const target = useMemo(
    () => (summary === null ? null : { conversation: read, workspacePath: summary.cwd }),
    [read, summary],
  );
  const resume = useResumeSession(target, onResumed);
  const follow = useConversationFollow(read, history, resume.error);
  const directory = useKnownEngines();
  // Read with no live session: what its engine can do is what `GET /engines` lists (plan 28, S-68).
  const taskList = ifCan(capabilitiesIn(directory, read.engine), 'taskList', conversation.taskList);
  const control: ResumeControl = {
    ...resume,
    resume: () => {
      // The subscription goes before the session is asked for: the conversation is about to be
      // shown live, and following it as history then would be two streams of one conversation.
      follow.hold();
      resume.resume();
    },
  };

  return (
    <ChatFrame
      label={title}
      keeper={keeper}
      tail={(tail) => <NewerPill tail={tail} messages={conversation.messages} />}
      header={
        <div className="flex items-start gap-2">
          <div className="flex min-w-0 flex-1 flex-col">
            <h3 className="truncate text-ui-sm font-ui-strong">{title}</h3>
            <p className="text-ui-xs text-muted-foreground">{t('history.screen.description')}</p>
          </div>
          <IconButton icon={X} label={t('history.screen.close')} onClick={onClose} />
        </div>
      }
      dock={
        summary !== null && (
          <>
            <TaskStrip list={taskList} />
            <WorkingElsewhere working={follow.working} />
            <FollowRefusal refusal={follow.refusal} />
            <ResumeControls resume={control} summary={summary} />
          </>
        )
      }
    >
      {history.isLoading && (
        <Skeleton className="h-24 w-full" aria-label={t('history.screen.loading')} />
      )}

      {!history.isLoading && history.error !== null && (
        <ErrorState error={history.error} onRetry={history.reload} />
      )}

      {summary !== null && (
        <>
          <Origin summary={summary} />
          <ToolReveal reference={read} history={history} />

          <LoadMore
            hasMore={history.hasEarlier}
            isLoading={history.isLoadingEarlier}
            error={history.earlierError}
            onLoadMore={history.loadEarlier}
            label={t('history.screen.loadEarlier')}
            loadingLabel={t('history.screen.loadingEarlier')}
          />

          <Transcript
            conversation={conversation}
            reference={read}
            folder={summary.cwd}
            onSearchEverything={history.hasEarlier ? history.loadEverything : undefined}
          />
        </>
      )}
    </ChatFrame>
  );
}

/** The tool call asked for from the trail: read back to, or — not in the conversation — said so. */
function ToolReveal({
  reference,
  history,
}: {
  readonly reference: ConversationRef;
  readonly history: ConversationHistory;
}): React.JSX.Element | null {
  const { t } = useTranslation();
  return useToolReveal(reference, history) ? (
    <p role="status" className="text-ui-sm text-muted-foreground">
      {t('transcript.error.toolUseUnknown')}
    </p>
  ) : null;
}

/**
 * Where the conversation came from and where it ran — and, when begun elsewhere, what that means. That
 * it is active elsewhere follows the most recent word on it, the follow's or the page's.
 */
function Origin({ summary }: { readonly summary: ConversationSummary }): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <>
      <p className="text-xs opacity-70">
        {t(summary.origin === 'ours' ? 'history.origin.ours' : 'history.origin.external')}
      </p>
      <p className="font-mono text-xs opacity-70">{summary.cwd}</p>

      {summary.origin === 'external' && (
        <p className="rounded bg-muted p-2 text-xs" role="note">
          {t('history.screen.externalNote')}
        </p>
      )}

      {summary.activity === 'activeElsewhere' && (
        <p className="rounded bg-muted p-2 text-xs" role="note">
          {t('history.screen.activeElsewhereNote')}
        </p>
      )}
    </>
  );
}

/**
 * The button that continues the conversation, and why it cannot be pressed when it cannot. One that
 * something else is writing now asks first (S-42).
 */
function ResumeControls({
  resume,
  summary,
}: {
  readonly resume: ResumeControl;
  readonly summary: ConversationSummary;
}): React.JSX.Element {
  const { t } = useTranslation();
  const [asking, setAsking] = useState(false);

  return (
    <>
      <Button
        size="touch"
        className="self-start"
        disabled={resume.isResuming || resume.connection !== 'ready'}
        onClick={() => {
          if (summary.activity === 'activeElsewhere') {
            setAsking(true);
          } else {
            resume.resume();
          }
        }}
      >
        {resume.isResuming ? t('history.screen.resuming') : t('history.screen.resume')}
      </Button>

      {resume.connection !== 'ready' && (
        <p className="text-xs opacity-70">{t(`connection.status.${resume.connection}`)}</p>
      )}

      {resume.error !== null && <ErrorState error={resume.error} />}

      <ForkDialog
        fork={
          asking
            ? {
                conversation: summary,
                confirm: () => {
                  setAsking(false);
                  resume.resume();
                },
                cancel: () => {
                  setAsking(false);
                },
              }
            : null
        }
      />
    </>
  );
}

/** What was said, or that nothing was. */
function Transcript({
  conversation,
  reference,
  folder,
  onSearchEverything,
}: {
  readonly conversation: ConversationHistory['conversation'];
  readonly reference: ConversationRef;
  readonly folder: string;
  readonly onSearchEverything: (() => void) | undefined;
}): React.JSX.Element {
  const { t } = useTranslation();

  return conversation.timeline.length === 0 ? (
    <EmptyState
      title={t('history.screen.emptyTitle')}
      description={t('history.screen.emptyDescription')}
    />
  ) : (
    <Conversation
      conversation={conversation}
      isPartial={false}
      folder={folder}
      reference={reference}
      {...(onSearchEverything === undefined ? {} : { onSearchEverything })}
    />
  );
}
