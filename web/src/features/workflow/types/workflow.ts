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

/** The forms a run is exported in (plan 33, B-06…B-08). */
export const RUN_EXPORT_FORMATS = ['yaml', 'bundle', 'md'] as const;
export type RunExportFormat = (typeof RUN_EXPORT_FORMATS)[number];
