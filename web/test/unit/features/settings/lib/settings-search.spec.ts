import { describe, expect, it } from 'vitest';

import { readSettingsSearch } from '@/features/settings';

describe('the search of a settings address — plan 37, B-15', () => {
  it('keeps a group that is a name, and drops anything else', () => {
    expect(readSettingsSearch({ group: 'emailAndWebhooks' })).toEqual({
      group: 'emailAndWebhooks',
    });
    expect(readSettingsSearch({})).toEqual({});
    expect(readSettingsSearch({ group: 3 })).toEqual({});
    expect(readSettingsSearch({ group: '../x' })).toEqual({});
    expect(readSettingsSearch({ group: '' })).toEqual({});
    expect(readSettingsSearch({ other: 'x' })).toEqual({});
  });
});
