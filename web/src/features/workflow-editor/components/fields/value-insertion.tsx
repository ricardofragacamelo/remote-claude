import { createContext, useContext, useMemo, useRef } from 'react';
import type { ReactNode } from 'react';

/** A field a value may be inserted into: its element, and how it puts a value at its cursor. */
export interface InsertionTarget {
  readonly element: HTMLElement;
  insert(value: string): void;
}

/** The field of a form that last took the focus — what "Available data" inserts into (D-10). */
interface Insertion {
  focused(target: InsertionTarget): void;
  /** The field that has the focus now, or `null` when none of the form's has. */
  target(): InsertionTarget | null;
}

const InsertionContext = createContext<Insertion | null>(null);

/**
 * Where the fields of a form say they took the focus (plan 42, B-09, D-10): the panel of the data
 * inserts the expression into the one that still has it — and, with none, copies it.
 */
export function InsertionProvider({
  children,
}: {
  readonly children: ReactNode;
}): React.JSX.Element {
  const last = useRef<InsertionTarget | null>(null);
  const insertion = useMemo<Insertion>(
    () => ({
      focused: (target) => {
        last.current = target;
      },
      target: () => {
        const target = last.current;
        return target !== null && target.element === globalThis.document.activeElement
          ? target
          : null;
      },
    }),
    [],
  );
  return <InsertionContext.Provider value={insertion}>{children}</InsertionContext.Provider>;
}

/** The insertion of the form around — `null` outside one, where nothing is inserted. */
export function useInsertion(): Insertion | null {
  return useContext(InsertionContext);
}

/** [value] put at the selection of [element], the text of the field before it [draft]. */
export function insertedAt(
  draft: string,
  element: HTMLInputElement | HTMLTextAreaElement,
  value: string,
): string {
  const start = element.selectionStart ?? draft.length;
  const end = element.selectionEnd ?? draft.length;
  return `${draft.slice(0, start)}${value}${draft.slice(end)}`;
}
