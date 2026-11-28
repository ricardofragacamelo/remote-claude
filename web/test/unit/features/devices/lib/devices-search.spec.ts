import { describe, expect, it } from 'vitest';

import { DEFAULT_DEVICES_SEARCH, readDevicesSearch } from '@/features/devices';

describe('readDevicesSearch — plan 17, B-16', () => {
  it('reads every field a link can carry — S-77', () => {
    expect(
      readDevicesSearch({
        status: 'pending',
        q: ' pixel ',
        sort: 'name',
        device: 'dev_1',
        approve: true,
      }),
    ).toEqual({ status: 'pending', q: 'pixel', sort: 'name', device: 'dev_1', approve: true });
  });

  it('falls back to the defaults, field by field, for anything it does not know — S-78', () => {
    expect(
      readDevicesSearch({ status: 'everything', q: '   ', sort: 3, device: '', approve: 'yes' }),
    ).toEqual({
      ...DEFAULT_DEVICES_SEARCH,
      q: undefined,
      device: undefined,
      approve: undefined,
    });
  });

  it('opens the approval only for a device', () => {
    expect(readDevicesSearch({ approve: true }).approve).toBeUndefined();
  });

  it('reads a number typed by hand as its digits', () => {
    expect(readDevicesSearch({ q: 8, device: 42 })).toMatchObject({ q: '8', device: '42' });
    expect(readDevicesSearch({ q: Number.NaN }).q).toBeUndefined();
  });

  it('starts on the active devices, by last access', () => {
    expect(readDevicesSearch({})).toEqual({
      status: 'active',
      q: undefined,
      sort: 'lastSeen',
      device: undefined,
      approve: undefined,
    });
  });
});
