import { useQuery } from '@tanstack/react-query';

import type {
  AuditEventDetailPayload,
  AuditInvocationDetailPayload,
  ToolDiffPayload,
} from '@remote-claude/contracts';

import type { AppError } from '@/shared/api/errors';
import { auditKeys } from '../lib/audit-keys';
import {
  fetchEvent,
  fetchInvocation,
  fetchInvocationByToolUse,
  fetchInvocationDiff,
} from '../services/audit.service';
import { readingOf } from './useAuditSummary';
import type { AuditReading } from './useAuditSummary';

/** One invocation and its story, by its permanent address (B-21, B-22). */
export function useAuditInvocation(id: string): AuditReading<AuditInvocationDetailPayload> {
  const query = useQuery<AuditInvocationDetailPayload, AppError>({
    queryKey: auditKeys.invocation(id),
    queryFn: () => fetchInvocation(id),
    refetchOnWindowFocus: false,
    retry: false,
  });
  return readingOf(query);
}

/** One invocation by the pair a tool card knows — "see in the trail" (B-33, S-137). */
export function useAuditInvocationByToolUse(
  sessionId: string,
  toolUseId: string,
): AuditReading<AuditInvocationDetailPayload> {
  const query = useQuery<AuditInvocationDetailPayload, AppError>({
    queryKey: auditKeys.toolUse(sessionId, toolUseId),
    queryFn: () => fetchInvocationByToolUse(sessionId, toolUseId),
    refetchOnWindowFocus: false,
    retry: false,
  });
  return readingOf(query);
}

/** One fact of the account, by its permanent address. */
export function useAuditEvent(id: string): AuditReading<AuditEventDetailPayload> {
  const query = useQuery<AuditEventDetailPayload, AppError>({
    queryKey: auditKeys.event(id),
    queryFn: () => fetchEvent(id),
    refetchOnWindowFocus: false,
    retry: false,
  });
  return readingOf(query);
}

/** The diff of an invocation that wrote a file, read when it is asked for (B-28). */
export function useAuditDiff(id: string, enabled: boolean): AuditReading<ToolDiffPayload> {
  const query = useQuery<ToolDiffPayload, AppError>({
    queryKey: auditKeys.diff(id),
    queryFn: () => fetchInvocationDiff(id),
    enabled,
    refetchOnWindowFocus: false,
    retry: false,
  });
  return readingOf(query);
}
