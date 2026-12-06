// A deliberate violation: a module that writes to the trail receiving a reader of it (plan 14, S-71).
import { DrizzleAuditInvocationReader } from '../../adapter/outbound/persistence/audit/drizzle-audit-invocation.reader';

export const reads = DrizzleAuditInvocationReader;
