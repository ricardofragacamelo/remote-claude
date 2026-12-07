/** Whether a folder is one the user may open — the allowlist of roots, asked of `workspace` (S-37). */
export interface WorkflowWorkspaces {
  allowed(folder: string, userId: string): Promise<boolean>;
}
