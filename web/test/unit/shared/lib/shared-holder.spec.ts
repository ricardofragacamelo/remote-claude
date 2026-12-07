import { describe, expect, it, vi } from 'vitest';

import { sharedHolder } from '@/shared/lib/shared-holder';

describe('one resource for every holder', () => {
  it('starts with the first holder, and stops when the last lets go — then starts again', () => {
    const stop = vi.fn();
    const start = vi.fn<(argument: string) => () => void>(() => stop);
    const hold = sharedHolder(start);

    const first = hold('a');
    const second = hold('b');
    expect(start).toHaveBeenCalledTimes(1);
    expect(start).toHaveBeenCalledWith('a');

    first();
    expect(stop).not.toHaveBeenCalled();
    second();
    expect(stop).toHaveBeenCalledTimes(1);

    hold('c')();
    expect(start).toHaveBeenCalledTimes(2);
    expect(stop).toHaveBeenCalledTimes(2);
  });
});
