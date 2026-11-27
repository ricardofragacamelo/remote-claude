import { describe, expect, it } from 'vitest';

import {
  createPreferencesStore,
  flag,
  oneOf,
  readPreferences,
} from '@/shared/lib/visitor-preferences';

const SPEC = {
  key: 'test.preferences',
  defaults: { size: 1, on: false },
  parse: (value: unknown) =>
    typeof value === 'object' && value !== null
      ? {
          size: oneOf([1, 2], (value as { size?: unknown }).size, 1),
          on: flag((value as { on?: unknown }).on, false),
        }
      : undefined,
};

describe('a group of preferences of this browser', () => {
  it('reads each value only when it is one it may be', () => {
    expect(oneOf([1, 2], 2, 1)).toBe(2);
    expect(oneOf([1, 2], 'x', 1)).toBe(1);
    expect(flag(true, false)).toBe(true);
    expect(flag('yes', false)).toBe(false);
  });

  it('is the defaults when nothing is kept, or the storage refuses', () => {
    expect(readPreferences(SPEC)).toEqual({ size: 1, on: false });
    expect(
      readPreferences(SPEC, () => {
        throw new Error('blocked');
      }),
    ).toEqual({ size: 1, on: false });
  });

  it('changes one at a time and keeps it for the next load', () => {
    const store = createPreferencesStore(SPEC);

    store.getState().set('size', 2);

    expect(store.getState().preferences).toEqual({ size: 2, on: false });
    expect(createPreferencesStore(SPEC).getState().preferences).toEqual({ size: 2, on: false });
  });
});
