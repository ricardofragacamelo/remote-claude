import { describe, expect, it } from 'vitest';

import {
  LAST_DAY_MS,
  devicesToShow,
  isLastDay,
  pendingByExpiry,
  pushDiagnosis,
} from '@/features/devices/lib/device-view';
import { DAY, aDevice, anApprovedDevice } from '../../../../support/devices';

const now = Date.now();
const pending = aDevice({
  id: 'p',
  displayName: 'Zeta',
  lastSeenAt: new Date(now - DAY).toISOString(),
});
const approved = anApprovedDevice({
  id: 'a',
  displayName: 'Alpha',
  label: 'Alpha',
  reportedName: 'SM-A',
  model: 'Galaxy',
  lastSeenAt: new Date(now).toISOString(),
  registeredAt: new Date(now - 10 * DAY).toISOString(),
});
const idle = anApprovedDevice({ id: 'i', displayName: 'Mid', model: null, inactive: true });
const revoked = anApprovedDevice({ id: 'r', displayName: 'Gone', status: 'revoked' });
const all = [approved, revoked, idle, pending];

const ids = (devices: readonly { id: string }[]): string[] => devices.map((device) => device.id);

describe('devicesToShow — S-82, S-83', () => {
  it.each([
    ['active', ['p', 'a', 'i']],
    ['pending', ['p']],
    ['approved', ['a', 'i']],
    ['inactive', ['i']],
    ['revoked', ['r']],
    ['all', ['p', 'a', 'r', 'i']],
  ] as const)('filters %s', (status, expected) => {
    expect(ids(devicesToShow(all, { status, sort: 'lastSeen' }, 'en'))).toEqual(expected);
  });

  it('searches the name shown, the label, the reported name and the model, ignoring case', () => {
    const show = (q: string): string[] =>
      ids(devicesToShow(all, { status: 'all', q, sort: 'name' }, 'en'));

    expect(show('alp')).toEqual(['a']);
    expect(show('sm-a')).toEqual(['a']);
    expect(show('GALAXY')).toEqual(['a']);
    expect(show('nothing')).toEqual([]);
  });

  it('pins pending first only in the default order', () => {
    expect(ids(devicesToShow(all, { status: 'all', sort: 'name' }, 'en'))).toEqual([
      'a',
      'r',
      'i',
      'p',
    ]);
    expect(
      ids(devicesToShow([approved, pending], { status: 'all', sort: 'registered' }, 'en')),
    ).toEqual(['p', 'a']);
  });
});

describe('isLastDay — S-84', () => {
  it('is urgent within the last day, and not before it', () => {
    const at = (ms: number) => aDevice({ pendingExpiresAt: new Date(now + ms).toISOString() });

    expect(isLastDay(at(LAST_DAY_MS), now)).toBe(true);
    expect(isLastDay(at(LAST_DAY_MS + 1), now)).toBe(false);
    expect(isLastDay(at(-1), now)).toBe(true);
    expect(isLastDay(anApprovedDevice(), now)).toBe(false);
  });
});

describe('pushDiagnosis — S-88', () => {
  const push = (overrides: Partial<ReturnType<typeof aDevice>['push']>) =>
    anApprovedDevice({
      push: { tokenPresent: true, osPermission: 'granted', lastDelivery: null, ...overrides },
    });
  const at = new Date(now).toISOString();

  it('blames the server first, whatever the phone says', () => {
    expect(pushDiagnosis(push({ tokenPresent: false }), false)).toBe('notConfigured');
  });

  it.each([
    [{}, 'ready'],
    [{ osPermission: 'denied' as const, tokenPresent: false }, 'osDisabled'],
    [{ tokenPresent: false }, 'noToken'],
    [
      { tokenPresent: false, lastDelivery: { at, outcome: 'tokenRejected' as const } },
      'tokenRejected',
    ],
    [{ lastDelivery: { at, outcome: 'tokenRejected' as const } }, 'ready'],
    [{ lastDelivery: { at, outcome: 'failed' as const } }, 'failed'],
    [{ lastDelivery: { at, outcome: 'rejected' as const } }, 'failed'],
    [{ lastDelivery: { at, outcome: 'delivered' as const } }, 'ready'],
    [{ osPermission: null }, 'ready'],
  ])('reads %o as %s', (overrides, expected) => {
    expect(pushDiagnosis(push(overrides), true)).toBe(expected);
  });
});

describe('pendingByExpiry — plan 17, B-22, B-23', () => {
  it('is the pending devices only, the soonest to expire first, one with no deadline last', () => {
    const never = aDevice({ id: 'never', pendingExpiresAt: null });
    const later = aDevice({ id: 'later', pendingExpiresAt: '2030-01-02T00:00:00.000Z' });
    const sooner = aDevice({ id: 'sooner', pendingExpiresAt: '2030-01-01T00:00:00.000Z' });
    const alsoNever = aDevice({ id: 'alsoNever', pendingExpiresAt: null });

    expect(
      pendingByExpiry([never, later, anApprovedDevice({ id: 'ok' }), sooner, alsoNever]).map(
        (device) => device.id,
      ),
    ).toEqual(['sooner', 'later', 'never', 'alsoNever']);
  });
});
