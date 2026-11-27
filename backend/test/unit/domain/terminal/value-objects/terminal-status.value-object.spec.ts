import { describe, expect, it } from 'vitest';

import { canTransitionTerminal } from '@domain/terminal';

describe('canTransitionTerminal', () => {
  it.each([
    ['starting', 'running', true],
    ['starting', 'exited', true],
    ['starting', 'detached', false],
    ['running', 'detached', true],
    ['running', 'exited', true],
    ['detached', 'running', true],
    ['detached', 'exited', true],
    ['exited', 'running', false],
    ['exited', 'starting', false],
  ] as const)('%s → %s is %s', (from, to, allowed) => {
    expect(canTransitionTerminal(from, to)).toBe(allowed);
  });
});
