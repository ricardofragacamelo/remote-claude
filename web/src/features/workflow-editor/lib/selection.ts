import type { WorkflowGraph, WorkflowIssue } from '@remote-claude/contracts';

/** A range of whole lines, as the text view selects it. */
export interface LineRange {
  readonly startLine: number;
  readonly startColumn: number;
  readonly endLine: number;
  readonly endColumn: number;
}

/** The lines of a node, as a selection of the text that covers them whole (S-58). */
export function linesOf(graph: WorkflowGraph, id: string | null): LineRange | null {
  const lines = graph.nodes.find((node) => node.id === id)?.lines ?? null;
  return lines === null
    ? null
    : // To the end of its last line — the engines clamp the column. Ending at the first column of the
      // next line would put the cursor, the end of the selection, in the step below (D-46).
      {
        startLine: lines.start,
        startColumn: 1,
        endLine: lines.end,
        endColumn: Number.MAX_SAFE_INTEGER,
      };
}

/** The step the line [line] is in — the innermost, when a group holds it (S-58). */
export function nodeAtLine(graph: WorkflowGraph, line: number): string | null {
  let found: { id: string; size: number } | null = null;
  for (const node of graph.nodes) {
    const lines = node.lines;
    if (lines !== null && line >= lines.start && line <= lines.end) {
      const size = lines.end - lines.start;
      if (found === null || size < found.size) {
        found = { id: node.id, size };
      }
    }
  }
  return found?.id ?? null;
}

/** The step an error is about — none for a field at the top of the text (S-60). */
export function nodeOfIssue(graph: WorkflowGraph, issue: WorkflowIssue): string | null {
  return (
    graph.nodes.find((node) =>
      node.errors.some(
        (error) => error.path === issue.path && error.messageKey === issue.messageKey,
      ),
    )?.id ?? null
  );
}

/** Whether the lines of the node [id] hold [line]. */
export function holds(graph: WorkflowGraph, id: string | null, line: number): boolean {
  const lines = graph.nodes.find((node) => node.id === id)?.lines ?? null;
  return lines !== null && line >= lines.start && line <= lines.end;
}
