import { useQuery } from '@tanstack/react-query';

import type {
  AuditEventDetailPayload,
  AuditInvocationDetailPayload,
} from '@remote-claude/contracts';

import type { AppError } from '@/shared/api/errors';
import { auditKeys } from '../lib/audit-keys';
import { fetchEvent, fetchInvocation } from '../services/audit.service';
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
