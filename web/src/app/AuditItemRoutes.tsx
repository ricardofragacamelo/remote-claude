import { useMemo } from 'react';
import { useNavigate, useParams } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { AuditEventPage, AuditInvocationPage, auditScreenHelp } from '@/features/audit';
import { ScreenFrame } from '@/shared/components/ScreenFrame';
import { auditLinkOf } from './AuditRoute';
import { useShellShortcuts } from './screen-shortcuts';
import { useOpenRule } from './useOpenRule';

/** The frame of an item's page: its title, and the trail's own purpose and help. */
function AuditItemFrame({
  title,
  children,
}: {
  readonly title: string;
  readonly children: React.ReactNode;
}): React.JSX.Element {
  const { t } = useTranslation();
  const shortcuts = useShellShortcuts();
  const extra = useMemo(() => auditScreenHelp(t), [t]);

  return (
    <ScreenFrame
      title={title}
      purpose={t('audit.screen.purpose')}
      help="audit.help"
      shortcuts={shortcuts}
      extra={extra}
    >
      {children}
    </ScreenFrame>
  );
}

/**
 * `/audit/invocations/$invocationId` — the permanent address of one invocation (plan 14, B-22): the
 * detail as a page, with the way back to the trail. Opened signed out, the sign-in comes back here.
 */
export function AuditInvocationRoute(): React.JSX.Element {
  const { t } = useTranslation();
  const { invocationId } = useParams({ from: '/_frame/audit/invocations/$invocationId' });
  const navigate = useNavigate();
  const openRule = useOpenRule();

  return (
    <AuditItemFrame title={t('audit.detail.title')}>
      <AuditInvocationPage
        invocationId={invocationId}
        link={auditLinkOf(invocationId)}
        onBack={() => void navigate({ to: '/audit' })}
        onOpenRule={openRule}
        onFilter={(search) => void navigate({ to: '/audit', search })}
      />
    </AuditItemFrame>
  );
}

/** `/audit/events/$eventId` — the permanent address of one fact of the account. */
export function AuditEventRoute(): React.JSX.Element {
  const { t } = useTranslation();
  const { eventId } = useParams({ from: '/_frame/audit/events/$eventId' });
  const navigate = useNavigate();

  return (
    <AuditItemFrame title={t('audit.event.title')}>
      <AuditEventPage eventId={eventId} onBack={() => void navigate({ to: '/audit' })} />
    </AuditItemFrame>
  );
}
