import { isMap, isScalar, isSeq, LineCounter, parseDocument } from 'yaml';
import type { Document, Node } from 'yaml';

import type { SourcePosition, SourceReading, WorkflowSourceReader } from '@application/workflow';
import type { IssuePath } from '@domain/workflow';

/** The most aliases one document may expand (plan 32, D-30): past it is a resource attack, not a workflow. */
export const WORKFLOW_MAX_ALIASES = 1_000;

/**
 * Reads the YAML of a workflow with the `yaml` library (plan 32, B-05), keeping the places of every
 * node so an error points at its line. The text is only read — never written back: what is kept is
 * the text as it came (S-08).
 */
export class YamlWorkflowSourceReader implements WorkflowSourceReader {
  constructor(private readonly maxAliases: number = WORKFLOW_MAX_ALIASES) {}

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
      value = document.toJS({ maxAliasCount: this.maxAliases });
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

function rangeStart(node: unknown): number | null {
  const range = (node as Node | null | undefined)?.range;
  return range === undefined || range === null ? null : range[0];
}
