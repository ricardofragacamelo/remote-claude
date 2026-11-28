import { describe, expect, it } from 'vitest';

import { ConfiguredOperators } from '@application/auth';
import { UserId } from '@domain/auth';

describe('the operators of the installation — plan 18, B-12', () => {
  it('is whoever the configuration lists, by `sub`', () => {
    const operators = new ConfiguredOperators(['auth|42', 'auth|7']);

    expect(operators.configured).toBe(true);
    expect(operators.isOperator(UserId.create('auth|42'))).toBe(true);
    expect(operators.isOperator(UserId.create('auth|8'))).toBe(false);
  });

  it('is nobody with an empty list — the default fails closed — S-07', () => {
    const operators = new ConfiguredOperators([]);

    expect(operators.configured).toBe(false);
    expect(operators.isOperator(UserId.create('auth|42'))).toBe(false);
  });

  it('decides by the `sub` alone: a role, a group or a permission is never asked — S-09', () => {
    const operators = new ConfiguredOperators(['auth|42']);

    // The policy takes an identity and nothing else; the claims of a token never reach it.
    expect(operators.isOperator.length).toBe(1);
    expect(operators.isOperator(UserId.create('operator'))).toBe(false);
    expect(operators.isOperator(UserId.create('AUTH|42'))).toBe(false);
  });
});
