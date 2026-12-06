import { useEffect, useRef, useState } from 'react';

import { usePageVisible } from '@/shared/hooks/usePageVisible';
import { followAudit } from '../services/audit-follow.service';

/** What the live trail tells the screen (plan 14, B-24). */
export interface AuditLive {
  /** Invocations and facts written since the list was read — the "N new". */
  readonly added: number;
  /** Whether lines changed invocations already on screen — their state is read again. */
  readonly changed: number;
  /** The list fell behind for good: reading it again is the only way. */
  readonly stale: boolean;
}

/**
 * Follows the trail while the tab is visible and the period is not closed in the past (S-107, S-108).
 * A hidden tab lets go; visible again, it follows from the last head it heard.
 *
 * @param head the head of the list on screen, `null` before the first page
 */
export function useAuditFollow(head: string | null, enabled: boolean): AuditLive {
  const visible = usePageVisible();
  const [live, setLive] = useState<AuditLive & { readonly head: string | null }>({
    head,
    added: 0,
    changed: 0,
    stale: false,
  });

  if (live.head !== head) {
    setLive({ head, added: 0, changed: 0, stale: false });
  }

  // The last head heard: a follow that starts again — the tab visible again — goes on from it. A new
  // list starts it over from its own head; declared before the follow, so it runs first.
  const heard = useRef(head);
  useEffect(() => {
    heard.current = head;
  }, [head]);

  useEffect(() => {
    const from = heard.current;
    if (from === null || !enabled || !visible) {
      return undefined;
    }
    return followAudit(from, {
      onArrival: (arrival) => {
        heard.current = arrival.head;
        setLive((current) => ({
          ...current,
          added: current.added + arrival.added,
          changed: current.changed + arrival.updated,
        }));
      },
      onStale: () => {
        setLive((current) => ({ ...current, stale: true }));
      },
    });
  }, [head, enabled, visible]);

  return { added: live.added, changed: live.changed, stale: live.stale };
}
