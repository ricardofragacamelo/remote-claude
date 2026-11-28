import { describe, expect, it } from 'vitest';

import { isRevocable, onlyPending, summarize } from '@/features/devices/lib/revocation-summary';
import { aDevice, anApprovedDevice, revokedNow } from '../../../../support/devices';

describe('summarize — plan 17, B-20, S-95, S-96', () => {
  const alpha = anApprovedDevice({ id: 'a', displayName: 'Alpha' });
  const bravo = anApprovedDevice({ id: 'b', displayName: 'Bravo' });

  it('counts revoked and unchanged as revoked, and names each failure with its reason', () => {
    expect(
      summarize(
        [
          { deviceId: 'a', outcome: 'revoked' },
          { deviceId: 'b', outcome: 'unchanged' },
          {
            deviceId: 'c',
            outcome: 'notFound',
            error: { code: 'NOT_FOUND', messageKey: 'common.error.notFound', params: { x: 1 } },
          },
        ],
        [alpha, bravo],
      ),
    ).toEqual({
      revoked: 2,
      failed: [{ deviceId: 'c', name: 'c', messageKey: 'common.error.notFound', params: { x: 1 } }],
    });
  });

  it('says the unexpected error for a failure that came without its envelope', () => {
    expect(summarize([{ deviceId: 'a', outcome: 'failed' }], [alpha]).failed).toEqual([
      { deviceId: 'a', name: 'Alpha', messageKey: 'common.error.unexpected', params: {} },
    ]);
  });
});

describe('isRevocable and onlyPending', () => {
  it('takes every state but revoked, and asks to refuse only a set of pending ones', () => {
    expect(isRevocable(aDevice())).toBe(true);
    expect(isRevocable(anApprovedDevice())).toBe(true);
    expect(isRevocable(revokedNow(aDevice()))).toBe(false);
    expect(onlyPending([aDevice(), aDevice({ id: 'x' })])).toBe(true);
    expect(onlyPending([aDevice(), anApprovedDevice()])).toBe(false);
    expect(onlyPending([])).toBe(false);
  });
});
