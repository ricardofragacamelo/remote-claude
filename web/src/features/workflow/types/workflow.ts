/** Where the files of an import come from (plan 32, B-33). */
export type ImportSource =
  | { readonly kind: 'text'; readonly yaml: string; readonly fileName: string | null }
  | { readonly kind: 'upload'; readonly file: File }
  | { readonly kind: 'folder'; readonly workspace: string; readonly path: string };

/** Where each file of an import goes — a workflow of the user, or `new` (D-28). */
export type ImportTargets = Readonly<Record<string, string>>;

/** What a page of runs is asked for. */
export interface RunFilters {
  readonly workflowId?: string | undefined;
  readonly status?: string | undefined;
  /** Only the runs that ran here, or only the imported ones (plan 33, B-22). */
  readonly origin?: 'native' | 'imported' | undefined;
}

/** The controls of a run (B-29). */
export type RunControl = 'pause' | 'resume' | 'stop' | 'abort' | 'continue';

/** The controls of one batch (plan 34, B-17). */
export type ItemControl = 'skip' | 'retry' | 'takeover' | 'handback';

/** Where a guidance goes: the session in course, or the next batch (plan 34, B-17). */
export type GuidanceTarget = 'current' | 'nextItem';

/**
 * A remediation as the route takes it (plan 34, B-16): the error and the verb, and what the chained
 * ones need besides — the text of a guidance, where to resume, the rule to grant, the version.
 */
export interface RemedyRequest {
  readonly error: number;
  readonly action: string;
  readonly text?: string;
  readonly step?: string;
  readonly item?: number;
  readonly rule?: { readonly pattern: string; readonly scope: 'project' | 'always' };
  readonly version?: number;
}

/** The forms a run is exported in (plan 33, B-06…B-08). */
export const RUN_EXPORT_FORMATS = ['yaml', 'bundle', 'md'] as const;
export type RunExportFormat = (typeof RUN_EXPORT_FORMATS)[number];

/** The autonomy profiles a run of a model may take (plan 34, B-22). */
export const AUTONOMY_PROFILES = ['supervised', 'balanced', 'autonomous'] as const;
export type AutonomyProfile = (typeof AUTONOMY_PROFILES)[number];

/** The commit policies a run of a model may take (plan 34, B-20). */
export const COMMIT_POLICIES = ['perItem', 'atEnd', 'never'] as const;
export type CommitPolicy = (typeof COMMIT_POLICIES)[number];

/** What a run of a model is started with: its inputs, and the fields of the form (D-29). */
export interface TemplateFields {
  readonly inputs: Readonly<Record<string, unknown>>;
  readonly workspace: string;
  readonly autonomy: AutonomyProfile;
  /** The agent of the run — each absent for its configured default (ADR-034). */
  readonly engine?: string;
  readonly model?: string;
  readonly effort?: string;
  readonly budgetUsd?: number;
  readonly timeout?: string;
  readonly commit?: CommitPolicy;
}
