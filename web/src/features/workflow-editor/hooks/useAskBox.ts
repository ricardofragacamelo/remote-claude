import { useCallback, useLayoutEffect, useRef, useState } from 'react';

import type { BuilderDraft } from '../lib/builder-draft';
import { PROMPT_MAX } from '../lib/quick-asks';

/** The box of the next request: its text, its cursor and the files it mentions. */
export interface AskBox {
  /** Takes the element of the box, to put the cursor where a mention left it. */
  attach(element: HTMLTextAreaElement | null): void;
  readonly text: string;
  readonly cursor: number;
  readonly files: readonly string[];
  addFile(path: string): void;
  removeFile(path: string): void;
  typed(text: string, cursor: number): void;
  moved(cursor: number): void;
  /** Writes in place of the person: the cursor goes to [cursor] once the box has the text. */
  write(text: string, cursor: number): void;
  clear(): void;
}

/** The state of the box (plan 38, B-13; plan 41, B-11) — [draft] put in it once, by its nonce. */
export function useAskBox(draft: BuilderDraft | null): AskBox {
  const element = useRef<HTMLTextAreaElement | null>(null);
  const [text, setText] = useState('');
  const [cursor, setCursor] = useState(0);
  const [files, setFiles] = useState<readonly string[]>([]);
  const [seen, setSeen] = useState<number | null>(null);
  const [caret, setCaret] = useState<{ readonly at: number } | null>(null);
  if (draft !== null && draft.nonce !== seen) {
    setSeen(draft.nonce);
    setText(draft.text.slice(0, PROMPT_MAX));
    setFiles(draft.attachments ?? []);
  }
  useLayoutEffect(() => {
    if (caret !== null) {
      element.current?.setSelectionRange(caret.at, caret.at);
    }
  }, [caret]);
  const attach = useCallback((next: HTMLTextAreaElement | null) => {
    element.current = next;
  }, []);
  return {
    attach,
    text,
    cursor,
    files,
    addFile: (path) => {
      setFiles((now) => (now.includes(path) ? now : [...now, path]));
    },
    removeFile: (path) => {
      setFiles((now) => now.filter((file) => file !== path));
    },
    typed: (next, at) => {
      setText(next);
      setCursor(at);
    },
    moved: setCursor,
    write: (next, at) => {
      setText(next);
      setCursor(at);
      setCaret({ at });
    },
    clear: () => {
      setText('');
      setCursor(0);
      setFiles([]);
    },
  };
}
