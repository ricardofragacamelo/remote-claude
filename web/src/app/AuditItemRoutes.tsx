import { useMemo } from 'react';
import { useNavigate, useParams } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import {
  AuditEventPage,
  AuditInvocationPage,
  AuditToolUsePage,
  auditScreenHelp,
} from '@/features/audit';
import { ScreenFrame } from '@/shared/components/ScreenFrame';
import { auditLinkOf } from './AuditRoute';
import { useShellShortcuts } from './screen-shortcuts';
import { useInvocationActions } from './useInvocationActions';
import { useOpenConversation } from './useOpenConversation';
import { useOpenDevice } from './useOpenDevice';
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
  const actions = useInvocationActions();

  return (
    <AuditItemFrame title={t('audit.detail.title')}>
      <AuditInvocationPage
        invocationId={invocationId}
        link={auditLinkOf(invocationId)}
        {...actions}
      />
    </AuditItemFrame>
  );
}

/** `/audit/events/$eventId` — the permanent address of one fact of the account. */
export function AuditEventRoute(): React.JSX.Element {
  const { t } = useTranslation();
  const { eventId } = useParams({ from: '/_frame/audit/events/$eventId' });
  const navigate = useNavigate();
  const openRule = useOpenRule();
  const openDevice = useOpenDevice();
  const openConversation = useOpenConversation();

  return (
    <AuditItemFrame title={t('audit.event.title')}>
      <AuditEventPage
        eventId={eventId}
        onBack={() => void navigate({ to: '/audit' })}
        onOpenDevice={openDevice}
        onOpenRule={openRule}
        onOpenConversation={openConversation}
      />
    </AuditItemFrame>
  );
}

/**
 * `/audit/calls/$sessionId/$toolUseId` — one invocation by the pair a tool card knows (plan 14, B-33):
 * "see in the trail" from the conversation, the rule's last answers, a phone's history.
 */
export function AuditToolUseRoute(): React.JSX.Element {
  const { t } = useTranslation();
  const { sessionId, toolUseId } = useParams({ from: '/_frame/audit/calls/$sessionId/$toolUseId' });
  const actions = useInvocationActions();

  return (
    <AuditItemFrame title={t('audit.detail.title')}>
      <AuditToolUsePage
        sessionId={sessionId}
        toolUseId={toolUseId}
        linkOf={(id) => auditLinkOf(id)}
        {...actions}
      />
    </AuditItemFrame>
  );
}
