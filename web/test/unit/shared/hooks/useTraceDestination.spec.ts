import { afterEach, describe, expect, it, vi } from 'vitest';

import { useTraceDestination } from '@/shared/hooks/useTraceDestination';

describe('where a trace leads — plan 18, B-20', () => {
  afterEach(() => {
    useTraceDestination.setState({ open: null });
  });

  it('is offered, and taken back only by whoever offered it', () => {
    const first = vi.fn();
    const second = vi.fn();
    const takeFirst = useTraceDestination.getState().offer(first);
    const takeSecond = useTraceDestination.getState().offer(second);

    takeFirst();
    expect(useTraceDestination.getState().open).toBe(second);

    takeSecond();
    expect(useTraceDestination.getState().open).toBeNull();
  });
});
