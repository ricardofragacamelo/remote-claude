import { useEffect, useRef } from 'react';

/** The id the element of a group carries, so a link can bring it into view. */
export function groupElementId(group: string): string {
  return `settings-group-${group}`;
}

/**
 * Brings the group a link named (`?group=emailAndWebhooks`, plan 37, B-15) into view, once the
 * variables are on screen — the section opens it from the start.
 */
export function useLinkedGroup(group: string | undefined, loaded: boolean): void {
  const shown = useRef(false);
  useEffect(() => {
    if (!loaded || group === undefined || shown.current) {
      return;
    }
    shown.current = true;
    document.getElementById(groupElementId(group))?.scrollIntoView({ block: 'start' });
  }, [loaded, group]);
}
