import { useCallback, useState } from 'react';
import type { FocusEvent } from 'react';

import type { KeyContext } from '../types/command';
import { useKeyContext } from './useKeyContext';

/** What to spread on the element whose focus makes a context live. */
export interface FocusKeyContextProps {
  readonly onFocus: () => void;
  readonly onBlur: (event: FocusEvent<HTMLElement>) => void;
}

/**
 * Makes [context]'s shortcuts live while the focus is inside the element the returned props go on —
 * the canvas and the palette of the workflow editor (plan 40, D-03): a `Delete` there removes a
 * step, and nowhere else.
 */
export function useFocusKeyContext(context: KeyContext): FocusKeyContextProps {
  const [focused, setFocused] = useState(false);
  useKeyContextWhen(context, focused);

  const onFocus = useCallback(() => {
    setFocused(true);
  }, []);
  const onBlur = useCallback((event: FocusEvent<HTMLElement>) => {
    // Moving inside the element is not leaving it.
    if (!event.currentTarget.contains(event.relatedTarget)) {
      setFocused(false);
    }
  }, []);

  return { onFocus, onBlur };
}

/** [context] live while [live] holds — `global` when it does not, which is always live anyway. */
function useKeyContextWhen(context: KeyContext, live: boolean): void {
  useKeyContext(live ? context : 'global');
}
