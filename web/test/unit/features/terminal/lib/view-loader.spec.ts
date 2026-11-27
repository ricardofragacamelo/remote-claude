import { afterEach, describe, expect, it, vi } from 'vitest';

import { createView, setViewFactory } from '@/features/terminal/lib/view-loader';
import type { TerminalView, ViewEvents, ViewOptions } from '@/features/terminal/types/view';

vi.mock('@/features/terminal/lib/xterm-view', () => ({
  createXtermView: () => ({ kind: 'xterm' }),
}));

describe('the view of a terminal, loaded on demand — plan 12, D-11', () => {
  afterEach(() => {
    setViewFactory();
  });

  it('is xterm.js, from its own chunk, unless another is stood in', async () => {
    const events = {} as ViewEvents;
    const options = {} as ViewOptions;

    expect(await createView(events, options)).toEqual({ kind: 'xterm' });

    const fake = {} as TerminalView;
    setViewFactory(() => Promise.resolve(fake));
    expect(await createView(events, options)).toBe(fake);
  });
});
