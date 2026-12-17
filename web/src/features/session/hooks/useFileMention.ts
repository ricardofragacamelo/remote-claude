import { useId, useState } from 'react';

import { driveMenu } from '../lib/completion-keys';
import { completionAt, replaceCompletion } from '../lib/composer-tokens';
import type { Completion } from '../lib/composer-tokens';
import { useFileMentionMenu } from './useCompletionMenus';
import type { MentionMenu } from './useCompletionMenus';

/** The `@` of a box that takes only files: its menu, and what the box hands it. */
export interface FileMention {
  readonly open: boolean;
  readonly listId: string;
  readonly active: number;
  readonly activeId: string | null;
  readonly menu: MentionMenu;
  /** Takes the option [index]: its path goes to `onFile`, and the `@` leaves the text. */
  pick(index: number): void;
  /** Handles a key of the box while the menu is open — `true` when it did. */
  keyDown(event: React.KeyboardEvent<HTMLTextAreaElement>): boolean;
}

/** What the box of the mention is: its text, where its cursor is, and how to write in it. */
export interface MentionBox {
  readonly folder: string;
  readonly text: string;
  readonly cursor: number;
  /** No more files fit: an `@` is a character as any other. */
  readonly off: boolean;
  write(text: string, cursor: number): void;
  onFile(path: string): void;
}

/** The `@` the cursor of [box] is completing — none when it takes no more, or its menu was [dismissed]. */
function mentionIn(box: MentionBox, dismissed: number | null): Completion | null {
  const found = box.off ? null : completionAt(box.text, box.cursor);
  return found?.kind === 'mention' && found.start !== dismissed ? found : null;
}

/**
 * The `@` of a box that only mentions files of a folder (plan 41, B-11): the search, the keys and the
 * list of the prompt of the folders (plan 08, B-48), without its providers nor its commands.
 */
export function useFileMention(box: MentionBox): FileMention {
  const listId = useId();
  const [dismissed, setDismissed] = useState<number | null>(null);
  const [active, setActive] = useState(0);
  const open = mentionIn(box, dismissed);
  const menu = useFileMentionMenu(box.folder, open?.query ?? null);
  const count = menu.options.length;
  const index = open === null || count === 0 ? -1 : Math.min(active, count - 1);

  const pick = (at: number): void => {
    const option = menu.options[at];
    if (open === null || option === undefined || option.kind === 'provider') {
      return;
    }
    const next = replaceCompletion(box.text, box.cursor, open, '');
    box.write(next.text, next.cursor);
    box.onFile(option.kind === 'typed' ? option.path : option.entry.path);
    setActive(0);
  };

  return {
    open: open !== null,
    listId,
    active: index,
    activeId: index === -1 ? null : `${listId}-${String(index)}`,
    menu,
    pick,
    keyDown: (event) => {
      if (open === null) {
        return false;
      }
      const close = (): void => {
        setDismissed(open.start);
      };
      return driveMenu(
        event,
        { index, count },
        { move: setActive, pick: () => pick(index), close },
      );
    },
  };
}
