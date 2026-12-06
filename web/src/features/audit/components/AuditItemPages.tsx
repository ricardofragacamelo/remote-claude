import { useTranslation } from 'react-i18next';

import type { AuditInvocationDetailPayload } from '@remote-claude/contracts';
import { ArrowLeft } from 'lucide-react';

import { Button } from '@/shared/components/ui/button';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import {
  useAuditEvent,
  useAuditInvocation,
  useAuditInvocationByToolUse,
} from '../hooks/useAuditDetail';
import type { AuditReading } from '../hooks/useAuditSummary';
import type { AuditSearch } from '../lib/audit-search';
import { AuditDetail } from './AuditDetail';
import type { ConversationTarget, SessionTarget } from './AuditDetail';
import { EventDetail } from './EventLine';
import type { EventActions } from './EventLine';

function Back({ onBack }: { onBack(): void }): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <Button variant="outline" onClick={onBack} className="self-start">
      <ArrowLeft aria-hidden className="size-4" />
      {t('audit.detail.back')}
    </Button>
  );
}

/** What the detail of an invocation can lead to, wherever it is shown. */
export interface InvocationActions {
  onOpenRule(ruleId: string): void;
  onFilter(search: AuditSearch): void;
  onOpenConversation(target: ConversationTarget): void;
  onOpenSession(target: SessionTarget): void;
}

export interface AuditInvocationPageProps extends InvocationActions {
  readonly invocationId: string;
  readonly link: string;
  onBack(): void;
}

/**
 * One invocation at its permanent address (plan 14, B-22): purged, it says the 90-day retention took
 * it (S-95); never written, the error with the way back (S-96).
 */
export function AuditInvocationPage({
  onBack,
  ...reading
}: AuditInvocationPageProps): React.JSX.Element {
  return (
    <div className="flex flex-col gap-4">
      <Back onBack={onBack} />
      <InvocationReading {...reading} />
    </div>
  );
}

/** One invocation read by its id — beside the list, or as a page. */
export function InvocationReading({
  invocationId,
  link,
  ...actions
}: Omit<AuditInvocationPageProps, 'onBack'>): React.JSX.Element {
  return <DetailState detail={useAuditInvocation(invocationId)} linkOf={() => link} {...actions} />;
}

export interface AuditToolUsePageProps extends InvocationActions {
  readonly sessionId: string;
  readonly toolUseId: string;
  /** The permanent address of the invocation, once it is known by its id. */
  linkOf(invocationId: string): string;
  onBack(): void;
}

/**
 * One invocation by the pair a tool card knows — "see in the trail", from where the person is (plan 14,
 * B-33, S-137). A pair the trail has not written yet — the card is faster than the trail — is the
 * error with the way to try again (S-138).
 */
export function AuditToolUsePage({
  sessionId,
  toolUseId,
  linkOf,
  onBack,
  ...actions
}: AuditToolUsePageProps): React.JSX.Element {
  return (
    <div className="flex flex-col gap-4">
      <Back onBack={onBack} />
      <DetailState
        detail={useAuditInvocationByToolUse(sessionId, toolUseId)}
        linkOf={linkOf}
        {...actions}
      />
    </div>
  );
}

/**
 * One invocation in its four states: reading, removed by the retention (S-95), failed with the way to
 * try again (S-96), or its story.
 */
function DetailState({
  detail,
  linkOf,
  onOpenRule,
  onFilter,
  onOpenConversation,
  onOpenSession,
}: InvocationActions & {
  readonly detail: AuditReading<AuditInvocationDetailPayload>;
  linkOf(invocationId: string): string;
}): React.JSX.Element {
  const { t } = useTranslation();

  if (detail.error?.code === 'AUDIT_ENTRY_PURGED') {
    return (
      <EmptyState title={t('audit.detail.purgedTitle')} description={t('audit.detail.purged')} />
    );
  }
  if (detail.error !== null) {
    return <ErrorState error={detail.error} onRetry={detail.reload} />;
  }
  return detail.data === null ? (
    <p className="text-ui-sm text-muted-foreground">{t('audit.detail.loading')}</p>
  ) : (
    <AuditDetail
      detail={detail.data}
      link={linkOf(detail.data.invocation.id)}
      onOpenRule={onOpenRule}
      onFilterSession={(session) => onFilter({ session })}
      onFilterFolder={(folder) => onFilter({ folder })}
      onOpenConversation={onOpenConversation}
      onOpenSession={onOpenSession}
    />
  );
}

/** One fact of the account at its permanent address. */
export function AuditEventPage({
  eventId,
  onBack,
  ...actions
}: EventActions & { readonly eventId: string; onBack(): void }): React.JSX.Element {
  const { t } = useTranslation();
  const event = useAuditEvent(eventId);

  return (
    <div className="flex flex-col gap-4">
      <Back onBack={onBack} />
      {event.error?.code === 'AUDIT_ENTRY_PURGED' ? (
        <EmptyState title={t('audit.detail.purgedTitle')} description={t('audit.detail.purged')} />
      ) : event.error !== null ? (
        <ErrorState error={event.error} onRetry={event.reload} />
      ) : event.data === null ? (
        <p className="text-ui-sm text-muted-foreground">{t('audit.detail.loading')}</p>
      ) : (
        <EventDetail event={event.data.event} {...actions} />
      )}
    </div>
  );
}
