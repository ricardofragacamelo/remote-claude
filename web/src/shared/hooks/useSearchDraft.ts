import { useEffect, useEffectEvent, useState } from 'react';

import { useDebouncedValue } from '@/shared/hooks/useDebouncedValue';

/** How long the search waits after the last keystroke before it goes to the URL. */
const SETTLE_MS = 250;

/** The search field, as the screen drives it. */
export interface SearchDraft {
  /** What is in the field right now — what the list is filtered by, as it is typed. */
  readonly draft: string;
  setDraft(text: string): void;
}

/** The text as the URL keeps it: trimmed, and absent when blank. */
function settled(text: string): string | undefined {
  return text.trim() === '' ? undefined : text.trim();
}

/**
 * The search text of a list whose state is its URL (plan 17, B-16, B-17; plan 18, B-18): the field answers every
 * keystroke, and the URL gets the text once it settles — as a replacement, since a step of the back
 * button per keystroke would make the button useless.
 *
 * And the other way: a search that changes under the field — the back button, a link, "clear
 * filters" — is put back in it, unless it is only the field's own text, trimmed, coming back.
 *
 * @param q the text in the URL
 * @param onSettled moves the URL to the settled text
 */
export function useSearchDraft(
  q: string | undefined,
  onSettled: (q: string | undefined) => void,
): SearchDraft {
  const [draft, setDraft] = useState(q ?? '');
  const [seen, setSeen] = useState(q);
  const typed = useDebouncedValue(draft, SETTLE_MS);

  // Adjusted while rendering, rather than in an effect: the field shows the URL's text on the
  // same render the URL changed, never one render late.
  if (q !== seen) {
    setSeen(q);
    if (q !== settled(draft)) {
      setDraft(q ?? '');
    }
  }

  // Reads the URL's text at the moment the typing settles — never a reason to run again by itself,
  // or clearing the filters would bring the old text back.
  const commit = useEffectEvent((text: string) => {
    const next = settled(text);

    if (next !== q) {
      onSettled(next);
    }
  });

  useEffect(() => {
    commit(typed);
  }, [typed]);

  return { draft, setDraft };
}
