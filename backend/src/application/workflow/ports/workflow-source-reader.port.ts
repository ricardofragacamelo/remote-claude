import type { IssuePath } from '@domain/workflow';

/** A place in the text: 1-based line and column. */
export interface SourcePosition {
  readonly line: number;
  readonly column: number;
}

/** The lines a part of the text takes, 1-based and inclusive (plan 36, B-05). */
export interface LineSpan {
  readonly start: number;
  readonly end: number;
}

/** A text read as a workflow — or why it could not be read at all (S-12). */
export type SourceReading =
  | {
      readonly kind: 'unreadable';
      /** `syntax` (tabs, a key twice, a broken quote…) or `aliases` (past the ceiling of D-30). */
      readonly reason: 'syntax' | 'aliases';
      readonly position: SourcePosition | null;
    }
  | {
      readonly kind: 'read';
      readonly value: unknown;
      /** Where [path] is in the text — the key it names, or the closest part of it that exists. */
      readonly locate: (path: IssuePath) => SourcePosition | null;
      /** The lines the key [path] names takes — its key and its value; `null` when it is not there. */
      readonly span: (path: IssuePath) => LineSpan | null;
    };

/**
 * Reads the YAML of a workflow (plan 32, B-05). The domain never knows YAML exists (proposal §8.1):
 * it gets the plain structure, and the places to point an error at.
 */
export interface WorkflowSourceReader {
  read(text: string): SourceReading;
}
