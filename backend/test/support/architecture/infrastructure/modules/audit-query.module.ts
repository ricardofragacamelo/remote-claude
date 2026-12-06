// The one module allowed to wire the readers of the trail (plan 14, S-71).
import { DrizzleAuditInvocationReader } from '../../adapter/outbound/persistence/audit/drizzle-audit-invocation.reader';

export const wired = DrizzleAuditInvocationReader;
