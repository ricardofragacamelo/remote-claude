import { describe, expect, it } from 'vitest';

import { runLimit } from '@application/workflow/run-limits';

describe('the limit a run was admitted with — plan 32, D-84', () => {
  it.each([
    [{ timeoutMs: 60_000 }, 60_000],
    [{ timeoutMs: '60000' }, 60_000],
    // No limit, never a limit of zero: `Number(null)` is 0 (S-260).
    [{ timeoutMs: null }, null],
    [{}, null],
    [{ timeoutMs: 'soon' }, null],
  ])('reads %j as %s', (limits, expected) => {
    expect(runLimit({ limits }, 'timeoutMs')).toBe(expected);
  });
});
