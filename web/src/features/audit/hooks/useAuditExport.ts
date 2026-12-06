import { useFileExport } from '@/shared/hooks/useFileExport';
import type { FileExport } from '@/shared/hooks/useFileExport';
import { exportTrail } from '../services/audit.service';
import type { AuditExportFormat } from '../services/audit.service';

export type { AuditExportFormat };

/** Where an export of the trail is. */
export type AuditExport = FileExport<[query: URLSearchParams, format: AuditExportFormat]>;

/** The line logged once a file of the trail is saved. */
const LOGGED = { op: 'audit.export', message: 'trail exported' } as const;

/**
 * Exports the filter of the list as a file and saves it (plan 14, B-32) — one at a time.
 */
export function useAuditExport(): AuditExport {
  return useFileExport(exportTrail, LOGGED);
}
