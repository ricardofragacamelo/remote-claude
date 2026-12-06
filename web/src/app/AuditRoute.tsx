import { useCallback, useMemo } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import {
  AUDIT_SHORTCUT_COMMANDS,
  AuditScreen,
  AuditExportButton,
  AuditViewsMenu,
  BudgetFacts,
  FileFacts,
  auditScreenHelp,
  readAuditSearch,
} from '@/features/audit';
import type { AuditSearch } from '@/features/audit';
import { ScreenFrame } from '@/shared/components/ScreenFrame';
import { useShellShortcuts } from './screen-shortcuts';
import { useOpenConversation, useOpenSession } from './useOpenConversation';
import { useOpenDevice } from './useOpenDevice';
import { useOpenRule } from './useOpenRule';

export { readAuditSearch };

/** The absolute address of an item of the trail — an invocation's, or `e:` and a fact's. */
export function auditLinkOf(id: string, origin: string = window.location.origin): string {
  return id.startsWith('e:')
    ? `${origin}/audit/events/${encodeURIComponent(id.slice(2))}`
    : `${origin}/audit/invocations/${encodeURIComponent(id)}`;
}

/**
 * `/audit` — the trail explained (plan 14, F2): the whole screen lives in the search, so a link pasted
 * on another device, or opened after the sign-in, is the same screen (S-76).
 */
export function AuditRoute(): React.JSX.Element {
  const { t } = useTranslation();
  const search = useSearch({ from: '/_frame/audit' });
  const navigate = useNavigate();
  const openRule = useOpenRule();
  const openDevice = useOpenDevice();
  const openConversation = useOpenConversation();
  const openSession = useOpenSession();
  const shortcuts = useShellShortcuts(AUDIT_SHORTCUT_COMMANDS);
  const extra = useMemo(() => auditScreenHelp(t), [t]);

  const onSearch = useCallback(
    (next: AuditSearch, options?: { readonly replace?: boolean }) => {
      void navigate({ to: '/audit', search: next, replace: options?.replace === true });
    },
    [navigate],
  );
  const openPage = useCallback(
    (id: string) => {
      void (id.startsWith('e:')
        ? navigate({ to: '/audit/events/$eventId', params: { eventId: id.slice(2) } })
        : navigate({ to: '/audit/invocations/$invocationId', params: { invocationId: id } }));
    },
    [navigate],
  );

  return (
    <ScreenFrame
      title={t('audit.screen.title')}
      purpose={t('audit.screen.purpose')}
      help="audit.help"
      shortcuts={shortcuts}
      extra={extra}
      actions={
        <div className="flex items-center gap-2">
          <AuditExportButton search={search} />
          <AuditViewsMenu search={search} onSearch={onSearch} />
        </div>
      }
      wide
    >
      <div className="flex flex-col gap-8">
        <AuditScreen
          search={search}
          onSearch={onSearch}
          onOpenRule={openRule}
          onOpenDevice={openDevice}
          onOpenConversation={openConversation}
          onOpenSession={openSession}
          onOpenPage={openPage}
          linkOf={auditLinkOf}
        />
        {/* The person's own writes to their files (plan 07, B-29) — failing on its own. */}
        <FileFacts />
        {/* The changes to the usage budgets, recorded before each held (plan 16, D-13, S-123). */}
        <BudgetFacts />
      </div>
    </ScreenFrame>
  );
}
