import { useMemo } from 'react';
import { useNavigate } from '@tanstack/react-router';

import type { AuditSearch, ConversationTarget, SessionTarget } from '@/features/audit';
import { useOpenConversation, useOpenSession } from './useOpenConversation';
import { useOpenRule } from './useOpenRule';

/** Where the detail of an invocation leads, from a page of its own (plan 14, B-22, B-27…B-29, B-33). */
export interface InvocationRouteActions {
  onOpenRule(ruleId: string): void;
  onFilter(search: AuditSearch): void;
  onOpenConversation(target: ConversationTarget): void;
  onOpenSession(target: SessionTarget): void;
  onBack(): void;
}

/** The navigations of the pages of one invocation — by its id, or by the pair a card knows. */
export function useInvocationActions(): InvocationRouteActions {
  const navigate = useNavigate();
  const onOpenRule = useOpenRule();
  const onOpenConversation = useOpenConversation();
  const onOpenSession = useOpenSession();

  return useMemo(
    () => ({
      onOpenRule,
      onOpenConversation,
      onOpenSession,
      onFilter: (search: AuditSearch) => void navigate({ to: '/audit', search }),
      onBack: () => void navigate({ to: '/audit' }),
    }),
    [navigate, onOpenConversation, onOpenRule, onOpenSession],
  );
}
