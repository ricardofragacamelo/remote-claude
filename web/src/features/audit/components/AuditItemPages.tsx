import { useTranslation } from 'react-i18next';
import { ArrowLeft } from 'lucide-react';

import { Button } from '@/shared/components/ui/button';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { useAuditEvent, useAuditInvocation } from '../hooks/useAuditDetail';
import type { AuditSearch } from '../lib/audit-search';
import { AuditDetail } from './AuditDetail';
import { EventLine } from './EventLine';

function Back({ onBack }: { onBack(): void }): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <Button variant="outline" onClick={onBack} className="self-start">
      <ArrowLeft aria-hidden className="size-4" />
      {t('audit.detail.back')}
    </Button>
  );
}

export interface AuditInvocationPageProps {
  readonly invocationId: string;
  readonly link: string;
  onBack(): void;
  onOpenRule(ruleId: string): void;
  onFilter(search: AuditSearch): void;
}

/**
 * One invocation at its permanent address (plan 14, B-22): purged, it says the 90-day retention took
 * it (S-95); never written, the error with the way back (S-96).
 */
export function AuditInvocationPage({
  invocationId,
  link,
  onBack,
  onOpenRule,
  onFilter,
}: AuditInvocationPageProps): React.JSX.Element {
  return (
    <div className="flex flex-col gap-4">
      <Back onBack={onBack} />
      <InvocationReading
        invocationId={invocationId}
        link={link}
        onOpenRule={onOpenRule}
        onFilter={onFilter}
      />
    </div>
  );
}

/**
 * One invocation read by its id, in its four states: reading, removed by the retention (S-95), failed
 * with the way to try again (S-96), or its story — beside the list, or as a page.
 */
export function InvocationReading({
  invocationId,
  link,
  onOpenRule,
  onFilter,
}: Omit<AuditInvocationPageProps, 'onBack'>): React.JSX.Element {
  const { t } = useTranslation();
  const detail = useAuditInvocation(invocationId);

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
      link={link}
      onOpenRule={onOpenRule}
      onFilterSession={(session) => onFilter({ session })}
      onFilterFolder={(folder) => onFilter({ folder })}
    />
  );
}

/** One fact of the account at its permanent address. */
export function AuditEventPage({
  eventId,
  onBack,
}: {
  readonly eventId: string;
  onBack(): void;
}): React.JSX.Element {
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
        <EventLine event={event.data.event} />
      )}
    </div>
  );
}
