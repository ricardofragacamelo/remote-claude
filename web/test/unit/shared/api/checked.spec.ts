import { describe, expect, it } from 'vitest';

import { checked } from '@/shared/api/checked';

describe('an answer checked against the contract', () => {
  const isNumber = (value: unknown): value is number => typeof value === 'number';

  it('passes an answer of the right shape through', () => {
    expect(checked(3, isNumber, 'here')).toBe(3);
  });

  it('turns any other into the unexpected error, its origin as the trace', () => {
    expect(() => checked('3', isNumber, 'here')).toThrow(
      expect.objectContaining({
        code: 'INTERNAL_ERROR',
        messageKey: 'common.error.unexpected',
        traceId: 'here',
      }) as Error,
    );
  });
});
