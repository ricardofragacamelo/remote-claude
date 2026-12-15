import { useCallback, useState } from 'react';
import type { Layout, LayoutChangedMeta } from 'react-resizable-panels';

import { readVisitor, writeVisitor } from '@/shared/lib/visitor-storage';

/**
 * The ways of the editor (plan 39, D-05; plan 40, D-11): the drawing with the palette, the text, or
 * the form of the top of the text.
 */
export type EditorMode = 'design' | 'text' | 'config';

/** How the drawing is shown: the canvas, or the list of its steps. */
export type FlowView = 'canvas' | 'list';

/** The panels that open and close — the palette, the problems, the assistant (plan 39, D-05). */
export interface EditorPanels {
  readonly palette: boolean;
  readonly problems: boolean;
  readonly assistant: boolean;
}

const DEFAULT_PANELS: EditorPanels = { palette: true, problems: true, assistant: false };

/** What the editor keeps of how the person laid it out (plan 36, S-32, S-83; plan 39, S-51). */
export interface EditorLayout {
  /** The sizes of the columns of the arrangement on screen — the mode, the assistant open or not. */
  readonly columns: Layout | undefined;
  /** The sizes kept of each arrangement, by its name (`design`, `text+assistant`…). */
  readonly arrangements: Readonly<Record<string, Layout>>;
  readonly rows: Layout | undefined;
  readonly mode: EditorMode;
  readonly panels: EditorPanels;
  /** The view of the drawing the person chose — kept across the modes and the columns (plan 39). */
  readonly flowView: FlowView | null;
  /** The groups the person closed and opened in this workflow — view state, never the text's. */
  readonly closed: readonly string[];
  readonly opened: readonly string[];
  /** Only the drawing, or only the text, on the whole screen (plan 40, D-15). */
  readonly focus: boolean;
}

const COLUMNS = 'workflowEditor.columns';
const ARRANGEMENTS = 'workflowEditor.arrangements';

/** The name of an arrangement of columns: the mode, and whether the assistant is open. */
function arrangementOf(mode: EditorMode, panels: EditorPanels): string {
  return panels.assistant ? `${mode}+assistant` : mode;
}

/** The arrangements kept, each one read on its own — one that is not sizes is dropped (S-52). */
function arrangementsOf(value: unknown): Readonly<Record<string, Layout>> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(value).flatMap(([name, kept]) => {
      const read = sizes(kept);
      return read === undefined ? [] : [[name, read] as const];
    }),
  );
}
const ROWS = 'workflowEditor.rows';
const MODE = 'workflowEditor.mode';
const FOCUS = 'workflowEditor.focus';

/** Whether the focus mode was on — anything not a boolean is off. */
function focusOf(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined;
}
const FLOW_VIEW = 'workflowEditor.flowView';

/** A view of the drawing this build knows, or none (S-52). */
function flowViewOf(value: unknown): FlowView | undefined {
  return value === 'canvas' || value === 'list' ? value : undefined;
}
const PANELS = 'workflowEditor.panels';

/** A mode this build knows, or the default (S-52). */
function modeOf(value: unknown): EditorMode | undefined {
  return value === 'design' || value === 'text' || value === 'config' ? value : undefined;
}

/** What is open, each flag read on its own — anything not a boolean falls to its default (S-52). */
function panelsOf(value: unknown): EditorPanels {
  const record =
    typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  const flag = (name: keyof EditorPanels): boolean => {
    const kept = record[name];
    return typeof kept === 'boolean' ? kept : DEFAULT_PANELS[name];
  };
  return { palette: flag('palette'), problems: flag('problems'), assistant: flag('assistant') };
}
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
  const mode = readVisitor(MODE, modeOf) ?? 'design';
  const panels = readVisitor(PANELS, panelsOf) ?? DEFAULT_PANELS;
  const arrangements = readVisitor(ARRANGEMENTS, arrangementsOf) ?? {};
  return {
    // The columns of plan 36 are the drawing's, until an arrangement of plan 39 was kept.
    columns: arrangements[arrangementOf(mode, panels)] ?? readVisitor(COLUMNS, sizes),
    arrangements,
    rows: readVisitor(ROWS, sizes),
    mode,
    panels,
    flowView: readVisitor(FLOW_VIEW, flowViewOf) ?? null,
    ...(readVisitor(groupsKey(workflowId), groups) ?? { closed: [], opened: [] }),
    focus: readVisitor(FOCUS, focusOf) ?? false,
  };
}

/** The layout of the editor and the setters that keep it — the panels survive closing the editor (S-32). */
export function useEditorLayout(workflowId: string) {
  const [layout, setLayout] = useState(() => readEditorLayout(workflowId));

  const keepColumns = useCallback((columns: Layout) => {
    setLayout((current) => {
      const arrangements = {
        ...current.arrangements,
        [arrangementOf(current.mode, current.panels)]: columns,
      };
      writeVisitor(ARRANGEMENTS, arrangements);
      return { ...current, columns, arrangements };
    });
  }, []);

  const keepRows = useCallback((rows: Layout) => {
    writeVisitor(ROWS, rows);
    setLayout((current) => ({ ...current, rows }));
  }, []);

  const setFlowView = useCallback((flowView: FlowView) => {
    writeVisitor(FLOW_VIEW, flowView);
    setLayout((current) => ({ ...current, flowView }));
  }, []);

  /** The focus mode on or off — kept with the layout (plan 40, S-101). */
  const setFocus = useCallback((focus: boolean) => {
    writeVisitor(FOCUS, focus);
    setLayout((current) => ({ ...current, focus }));
  }, []);

  const setMode = useCallback((mode: EditorMode) => {
    writeVisitor(MODE, mode);
    setLayout((current) => ({
      ...current,
      mode,
      columns: current.arrangements[arrangementOf(mode, current.panels)],
    }));
  }, []);

  /** Opens or closes [panel] — or sets it to [open] when given. */
  const togglePanel = useCallback((panel: keyof EditorPanels, open?: boolean) => {
    setLayout((current) => {
      const panels = { ...current.panels, [panel]: open ?? !current.panels[panel] };
      writeVisitor(PANELS, panels);
      return {
        ...current,
        panels,
        columns: current.arrangements[arrangementOf(current.mode, panels)],
      };
    });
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

  return {
    layout,
    columnsChanged,
    rowsChanged,
    toggleGroup,
    setMode,
    togglePanel,
    setFlowView,
    setFocus,
  };
}
