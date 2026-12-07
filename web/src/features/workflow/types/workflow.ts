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
}

/** The controls of a run (B-29). */
export type RunControl = 'pause' | 'resume' | 'stop' | 'abort' | 'continue';
