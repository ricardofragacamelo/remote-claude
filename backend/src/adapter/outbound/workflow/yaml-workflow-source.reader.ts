import { isMap, isScalar, isSeq, LineCounter, parseDocument } from 'yaml';
import type { Document, Node } from 'yaml';

import type {
  LineSpan,
  SourcePosition,
  SourceReading,
  WorkflowSourceReader,
} from '@application/workflow';
import type { IssuePath } from '@domain/workflow';

/** The most aliases one document may expand (plan 32, D-30): past it is a resource attack, not a workflow. */
export const WORKFLOW_MAX_ALIASES = 1_000;

/**
 * Reads the YAML of a workflow with the `yaml` library (plan 32, B-05), keeping the places of every
 * node so an error points at its line. The text is only read — never written back: what is kept is
 * the text as it came (S-08).
 */
export class YamlWorkflowSourceReader implements WorkflowSourceReader {
  private readonly maxAliasesOf: () => number;

  /** @param maxAliases the ceiling, or the function that reads it in force (ADR-033) */
  constructor(maxAliases: number | (() => number) = WORKFLOW_MAX_ALIASES) {
    this.maxAliasesOf = typeof maxAliases === 'number' ? () => maxAliases : maxAliases;
  }

  read(text: string): SourceReading {
    const lines = new LineCounter();
    const document = parseDocument(text, { lineCounter: lines, uniqueKeys: true });
    const position = (offset: number): SourcePosition => {
      const { line, col } = lines.linePos(offset);
      return { line, column: col };
    };

    const [error] = document.errors;
    if (error !== undefined) {
      return { kind: 'unreadable', reason: 'syntax', position: position(error.pos[0]) };
    }

    let value: unknown;
    try {
      value = document.toJS({ maxAliasCount: this.maxAliasesOf() });
    } catch {
      return { kind: 'unreadable', reason: 'aliases', position: null };
    }

    return {
      kind: 'read',
      value,
      locate: (path) => {
        const offset = offsetOf(document, path);
        return offset === null ? null : position(offset);
      },
      span: (path) => spanOf(document, path, lines),
    };
  }
}

/** Where [path] starts: the key it names in a map, the item it names in a list, or the closest part that exists. */
function offsetOf(document: Document, path: IssuePath): number | null {
  let node: unknown = document.contents;
  let offset: number | null = rangeStart(node);

  for (const part of path) {
    if (isMap(node)) {
      const pair = node.items.find((item) => isScalar(item.key) && item.key.value === part);
      if (pair === undefined) {
        return offset;
      }
      offset = rangeStart(pair.key) ?? offset;
      node = pair.value;
    } else if (isSeq(node) && typeof part === 'number' && node.items[part] !== undefined) {
      node = node.items[part];
      offset = rangeStart(node) ?? offset;
    } else {
      return offset;
    }
  }
  return offset;
}

/**
 * The lines the key [path] names takes, from its key to the end of its value (plan 36, B-05) — `null`
 * when the path is not there whole.
 */
function spanOf(document: Document, path: IssuePath, lines: LineCounter): LineSpan | null {
  let node: unknown = document.contents;
  let start: number | null = null;
  for (const part of path) {
    if (!isMap(node)) {
      return null;
    }
    const pair = node.items.find((item) => isScalar(item.key) && item.key.value === part);
    if (pair === undefined) {
      return null;
    }
    start = rangeStart(pair.key);
    node = pair.value;
  }
  const range = (node as Node | null | undefined)?.range;
  if (start === null || range === undefined || range === null) {
    return null;
  }
  const end = Math.max(start, range[1] - 1);
  return { start: lines.linePos(start).line, end: lines.linePos(end).line };
}

function rangeStart(node: unknown): number | null {
  const range = (node as Node | null | undefined)?.range;
  return range === undefined || range === null ? null : range[0];
}
