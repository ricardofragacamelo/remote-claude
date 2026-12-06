import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';

import { useAuditFollow } from '@/features/audit/hooks/useAuditFollow';
import * as follow from '@/features/audit/services/audit-follow.service';
import type { AuditFollowListener } from '@/features/audit/services/audit-follow.service';

/** Hides or shows the tab, the way the browser says it. */
function setVisibility(state: 'hidden' | 'visible'): void {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  document.dispatchEvent(new Event('visibilitychange'));
}

/** The live trail on screen, while the tab is visible — plan 14, B-24. */
describe('useAuditFollow', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    setVisibility('visible');
  });

  it('a hidden tab lets go; visible again, it follows from the last head it heard — S-107', () => {
    const stops: string[] = [];
    let heard: AuditFollowListener | null = null;
    const spy = vi.spyOn(follow, 'followAudit').mockImplementation((head, listener) => {
      heard = listener;
      return () => stops.push(head);
    });
    renderHook(() => useAuditFollow('a.10.2', true));

    act(() => heard?.onArrival({ added: 1, updated: 0, head: 'a.11.2' }));
    act(() => setVisibility('hidden'));
    act(() => setVisibility('visible'));

    expect(spy.mock.calls.map(([head]) => head)).toEqual(['a.10.2', 'a.11.2']);
    expect(stops).toEqual(['a.10.2']);
  });

  it('a new list starts the count over, from its own head; with nothing read, nothing is followed', () => {
    const spy = vi.spyOn(follow, 'followAudit').mockImplementation(() => () => undefined);
    const { result, rerender } = renderHook(
      ({ head }: { head: string | null }) => useAuditFollow(head, true),
      { initialProps: { head: null as string | null } },
    );
    expect(spy).not.toHaveBeenCalled();

    rerender({ head: 'a.20.0' });

    expect(spy.mock.calls.map(([head]) => head)).toEqual(['a.20.0']);
    expect(result.current).toEqual({ added: 0, changed: 0, stale: false });
  });
});
