import type {
  DiagnosticsHealthReportPayload,
  DiagnosticsHealthReportPayloadItemsItem,
} from '@remote-claude/contracts';

/** The health of the installation, item by item, as `GET /diagnostics/health` answers it. */
export type HealthReport = DiagnosticsHealthReportPayload;

/** One check of the report. */
export type HealthItem = DiagnosticsHealthReportPayloadItemsItem;

/** What one check found. */
export type HealthItemStatus = HealthItem['status'];

/** Where the screen groups a check — `engine` is one group per engine. */
export type HealthCategory = HealthItem['category'];

/** A group of the screen: a category, or one engine, with its items problems first. */
export interface HealthGroup {
  /** `server`, `database`… or `engine:<id>`. */
  readonly id: string;

  /** The category, and for an engine group which engine — its name as `GET /engines` says it. */
  readonly category: HealthCategory;
  readonly engine: { readonly id: string; readonly displayName: string } | null;
  readonly items: readonly HealthItem[];
}
