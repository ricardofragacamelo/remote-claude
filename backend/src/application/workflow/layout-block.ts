import { isRecord } from '@domain/shared';
import type { WorkflowIssue } from '@domain/workflow';
import type { LayoutDirection, LayoutPoint } from './ports/graph-layout.port';

/** A note on the canvas, as the graph carries it (plan 40, D-06): its place rounded to the pixel. */
export interface GraphNote {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly text: string;
}

/** The `layout` block of a text, or nothing. */
function layoutOf(raw: Readonly<Record<string, unknown>>): Readonly<Record<string, unknown>> {
  const layout = raw['layout'];
  return isRecord(layout) ? layout : {};
}

/** A coordinate the drawing can use: a finite number, rounded — the origin otherwise (S-23). */
function coordinate(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : 0;
}

/**
 * The positions the `layout` block fixes (plan 36, S-22) — a name of no node, or no numbers, is
 * ignored, and so is every key of ours, which begins with `$` (plan 40, D-01; S-12).
 */
export function fixedPositions(raw: Readonly<Record<string, unknown>>): Map<string, LayoutPoint> {
  const fixed = new Map<string, LayoutPoint>();
  for (const [name, at] of Object.entries(layoutOf(raw))) {
    if (
      !name.startsWith('$') &&
      isRecord(at) &&
      Number.isFinite(at['x']) &&
      Number.isFinite(at['y'])
    ) {
      fixed.set(name, { x: Math.round(at['x'] as number), y: Math.round(at['y'] as number) });
    }
  }
  return fixed;
}

/** Which way the text asks its drawing to flow (plan 40, D-05) — down, unless it says right. */
export function directionOf(raw: Readonly<Record<string, unknown>>): LayoutDirection {
  return layoutOf(raw)['$direction'] === 'right' ? 'right' : 'down';
}

/**
 * The notes of the canvas (plan 40, D-06): each one with an id and a text, drawn once — a repeated id
 * keeps its first —, its place rounded, the origin when it is not a finite number (S-22, S-23).
 */
export function notesOf(raw: Readonly<Record<string, unknown>>): readonly GraphNote[] {
  const listed = layoutOf(raw)['$notes'];
  const notes: GraphNote[] = [];
  const seen = new Set<string>();
  for (const entry of Array.isArray(listed) ? (listed as unknown[]) : []) {
    if (
      isRecord(entry) &&
      typeof entry['id'] === 'string' &&
      typeof entry['text'] === 'string' &&
      !seen.has(entry['id'])
    ) {
      seen.add(entry['id']);
      notes.push({
        id: entry['id'],
        x: coordinate(entry['x']),
        y: coordinate(entry['y']),
        text: entry['text'],
      });
    }
  }
  return notes;
}

/**
 * What the `layout` block says that the drawing has to guess (plan 40, B-06; D-06): a note whose id
 * another note already has — drawn once. A warning: a version with it still activates, and runs as it
 * would without it. A place that is no number is the schema's to refuse.
 */
export function layoutWarnings(raw: Readonly<Record<string, unknown>>): readonly WorkflowIssue[] {
  const listed = layoutOf(raw)['$notes'];
  const warnings: WorkflowIssue[] = [];
  const seen = new Set<string>();
  (Array.isArray(listed) ? (listed as unknown[]) : []).forEach((entry, index) => {
    if (!isRecord(entry) || typeof entry['id'] !== 'string') {
      return;
    }
    const path = ['layout', '$notes', index];
    if (seen.has(entry['id'])) {
      warnings.push({
        path,
        messageKey: 'workflow.warning.noteRepeated',
        params: { id: entry['id'] },
      });
    }
    seen.add(entry['id']);
  });
  return warnings;
}
