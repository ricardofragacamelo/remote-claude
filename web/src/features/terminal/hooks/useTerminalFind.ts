import { useState } from 'react';
import { useStore } from 'zustand';

import type { FindOptions, FindResult } from '../types/view';
import { terminalController } from './terminal-controller';

/** The find bar of one terminal (plan 12, B-19). */
export interface TerminalFind {
  readonly open: boolean;
  readonly query: string;
  readonly options: FindOptions;

  /** A regular expression that does not compile — said beside the field, nothing searched (S-144). */
  readonly invalid: boolean;
  readonly result: FindResult | null;
  setQuery(query: string): void;
  toggle(option: keyof FindOptions): void;
  next(): void;
  previous(): void;
  close(): void;
}

/** Whether the query can be searched as the options read it. */
export function validQuery(query: string, options: FindOptions): boolean {
  if (!options.regex) {
    return true;
  }

  try {
    new RegExp(query);
    return true;
  } catch {
    return false;
  }
}

/** Searches a terminal's scrollback — the buffer in the browser; the server takes no part. */
export function useTerminalFind(folder: string, key: string): TerminalFind {
  const controller = terminalController(folder);
  const open = useStore(controller.store, (state) => state.findOpen === key);
  const result = useStore(controller.store, (state) => state.findResults[key] ?? null);
  const [query, setQueryState] = useState('');
  const [options, setOptions] = useState<FindOptions>({
    regex: false,
    caseSensitive: false,
    wholeWord: false,
  });
  const invalid = !validQuery(query, options);

  const search = (text: string, with_: FindOptions, direction: 'next' | 'previous'): void => {
    const runtime = controller.runtime(key);

    if (text === '' || !validQuery(text, with_)) {
      runtime?.clearFind();
      return;
    }

    runtime?.find(text, with_, direction);
  };

  return {
    open,
    query,
    options,
    invalid,
    result,
    setQuery(next) {
      setQueryState(next);
      search(next, options, 'next');
    },
    toggle(option) {
      const next = { ...options, [option]: !options[option] };
      setOptions(next);
      search(query, next, 'next');
    },
    next: () => {
      search(query, options, 'next');
    },
    previous: () => {
      search(query, options, 'previous');
    },
    close() {
      controller.runtime(key)?.clearFind();
      controller.store.setState({ findOpen: null });
      controller.runtime(key)?.focus();
    },
  };
}
