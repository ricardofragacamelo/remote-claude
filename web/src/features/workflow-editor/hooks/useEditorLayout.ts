import { useCallback, useState } from 'react';
import type { Layout, LayoutChangedMeta } from 'react-resizable-panels';

import { readVisitor, writeVisitor } from '@/shared/lib/visitor-storage';

/** What the editor keeps of how the person laid it out (plan 36, S-32, S-83). */
export interface EditorLayout {
  readonly columns: Layout | undefined;
  readonly rows: Layout | undefined;
  /** The groups the person closed and opened in this workflow — view state, never the text's. */
  readonly closed: readonly string[];
  readonly opened: readonly string[];
}

const COLUMNS = 'workflowEditor.columns';
const ROWS = 'workflowEditor.rows';
const groupsKey = (workflowId: string) => `workflowEditor.groups.${workflowId}`;

function sizes(value: unknown): Layout | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined;
  }
  const entries = Object.entries(value);
  return entries.length > 0 && entries.every(([, size]) => typeof size === 'number')
    ? (Object.fromEntries(entries) as Layout)
    : undefined;
}

function names(value: unknown): readonly string[] {
  return Array.isArray(value)
    ? value.filter((name): name is string => typeof name === 'string')
    : [];
}

function groups(value: unknown): { closed: readonly string[]; opened: readonly string[] } {
  const record =
    typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  return { closed: names(record['closed']), opened: names(record['opened']) };
}

/** Reads what this browser kept — the default for anything it does not recognise. */
export function readEditorLayout(workflowId: string): EditorLayout {
  return {
    columns: readVisitor(COLUMNS, sizes),
    rows: readVisitor(ROWS, sizes),
    ...(readVisitor(groupsKey(workflowId), groups) ?? { closed: [], opened: [] }),
  };
}

/** The layout of the editor and the setters that keep it — the panels survive closing the editor (S-32). */
export function useEditorLayout(workflowId: string) {
  const [layout, setLayout] = useState(() => readEditorLayout(workflowId));

  const keepColumns = useCallback((columns: Layout) => {
    writeVisitor(COLUMNS, columns);
    setLayout((current) => ({ ...current, columns }));
  }, []);

  const keepRows = useCallback((rows: Layout) => {
    writeVisitor(ROWS, rows);
    setLayout((current) => ({ ...current, rows }));
  }, []);

  /** Closes a group drawn open, or opens one drawn closed — closed by default when [closedNow] says so. */
  const toggleGroup = useCallback(
    (id: string, closedNow: boolean) => {
      setLayout((current) => {
        const closed = current.closed.filter((name) => name !== id);
        const opened = current.opened.filter((name) => name !== id);
        const next = closedNow
          ? { closed, opened: [...opened, id] }
          : { closed: [...closed, id], opened };
        writeVisitor(groupsKey(workflowId), next);
        return { ...current, ...next };
      });
    },
    [workflowId],
  );

  /** A layout the person dragged is kept; one the panels settled on by themselves is not. */
  const columnsChanged = useCallback(
    (columns: Layout, meta: LayoutChangedMeta) => {
      if (meta.isUserInteraction) {
        keepColumns(columns);
      }
    },
    [keepColumns],
  );
  const rowsChanged = useCallback(
    (rows: Layout, meta: LayoutChangedMeta) => {
      if (meta.isUserInteraction) {
        keepRows(rows);
      }
    },
    [keepRows],
  );

  return { layout, columnsChanged, rowsChanged, toggleGroup };
}
