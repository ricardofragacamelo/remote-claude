import type { WorkflowGraphNode } from '@remote-claude/contracts';

/** Text compared without case or accent — "decisao" finds "Decisão" (plan 40, D-10). */
export function plainText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

/**
 * The steps a search finds (plan 40, B-11; D-10): by the step's name, the label of its action — as
 * [labelOf] words it — and its description, in the order of the drawing. The reserved nodes — the
 * trigger, the ends, a ghost — are never found, and an empty search finds nothing.
 */
export function searchSteps(
  nodes: readonly WorkflowGraphNode[],
  query: string,
  labelOf: (node: WorkflowGraphNode) => string,
): readonly string[] {
  const wanted = plainText(query.trim());
  if (wanted === '') {
    return [];
  }
  return nodes
    .filter((node) => node.name !== '' && !node.id.startsWith('$'))
    .filter((node) =>
      plainText(`${node.name}\n${labelOf(node)}\n${node.description ?? ''}`).includes(wanted),
    )
    .map((node) => node.id);
}

/**
 * The place [step] steps to from [at] in [found], going round at both ends — from none chosen yet
 * (`-1`), forward is the first and back the last; `-1` with none found.
 */
export function stepThrough(found: readonly string[], at: number, step: 1 | -1): number {
  if (found.length === 0) {
    return -1;
  }
  if (at < 0) {
    return step === 1 ? 0 : found.length - 1;
  }
  return (at + step + found.length) % found.length;
}
