import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { useSettingsView } from '@/features/installation-settings/hooks/useSettingsView';
import type {
  Setting,
  SettingsView,
  SettingTexts,
} from '@/features/installation-settings/types/installation-settings';
import { aSetting, aView } from '../../../../support/installation-settings';

const view = aView([
  aSetting({ key: 'W_COST', group: 'workflows', revision: '2', source: 'database' }),
  aSetting({ key: 'W_TIMEOUT', group: 'workflows' }),
  aSetting({ key: 'S_MAX', group: 'sessions', apply: 'restart' }),
  aSetting({ key: 'L_LEVEL', group: 'logs', revision: '1', source: 'database' }),
  aSetting({ key: 'L_FILE', group: 'logs' }),
]);

const textsOf = (setting: Setting): SettingTexts => ({
  name: setting.key.toLowerCase(),
  help: '',
  impact: '',
});

function viewOf(current: SettingsView | undefined) {
  return renderHook(
    ({ list }: { list: SettingsView | undefined }) => useSettingsView(list, textsOf),
    {
      initialProps: { list: current },
    },
  );
}

const shape = (groups: ReturnType<typeof useSettingsView>['groups']) =>
  groups.map((entry) => ({
    id: entry.group.id,
    open: entry.open,
    shown: entry.settings.map((setting) => setting.key),
  }));

describe('the accordions of the section — S-84, S-139', () => {
  it('has nothing before the list is read', () => {
    const { result } = viewOf(undefined);
    expect(result.current.groups).toEqual([]);
    act(() => {
      result.current.openAll();
    });
    expect(result.current.groups).toEqual([]);
  });

  it('starts with every group closed, with its count and how many the screen changed', () => {
    const { result } = viewOf(view);
    expect(
      result.current.groups.map((entry) => [
        entry.group.id,
        entry.total,
        entry.changed,
        entry.open,
      ]),
    ).toEqual([
      ['workflows', 2, 1, false],
      ['sessions', 1, 0, false],
      ['logs', 2, 1, false],
    ]);
    expect(result.current.narrowed).toBe(false);
  });

  it('opens and closes one group, and opens and closes them all', () => {
    const { result } = viewOf(view);

    act(() => {
      result.current.toggle('sessions');
    });
    expect(shape(result.current.groups).map((group) => group.open)).toEqual([false, true, false]);

    act(() => {
      result.current.toggle('sessions');
    });
    expect(shape(result.current.groups).map((group) => group.open)).toEqual([false, false, false]);

    act(() => {
      result.current.openAll();
    });
    expect(shape(result.current.groups).map((group) => group.open)).toEqual([true, true, true]);

    act(() => {
      result.current.closeAll();
    });
    expect(shape(result.current.groups).map((group) => group.open)).toEqual([false, false, false]);
  });
});

describe('a search or a filter — S-141', () => {
  it('opens the groups with results and hides the empty ones', () => {
    const { result } = viewOf(view);

    act(() => {
      result.current.setQuery('cost');
    });

    expect(result.current.narrowed).toBe(true);
    expect(shape(result.current.groups)).toEqual([
      { id: 'workflows', open: true, shown: ['W_COST'] },
    ]);
  });

  it('narrows by a filter alone, and both together', () => {
    const { result } = viewOf(view);

    act(() => {
      result.current.setFilter('changed');
    });
    expect(shape(result.current.groups)).toEqual([
      { id: 'workflows', open: true, shown: ['W_COST'] },
      { id: 'logs', open: true, shown: ['L_LEVEL'] },
    ]);

    act(() => {
      result.current.setQuery('level');
    });
    expect(shape(result.current.groups)).toEqual([{ id: 'logs', open: true, shown: ['L_LEVEL'] }]);
    expect(result.current.groups[0]?.total).toBe(2);
  });

  it('counts a search of blanks as no search', () => {
    const { result } = viewOf(view);
    act(() => {
      result.current.setQuery('   ');
    });
    expect(result.current.narrowed).toBe(false);
    expect(result.current.groups).toHaveLength(3);
  });

  it('gives back the accordions as the person left them when cleared', () => {
    const { result } = viewOf(view);
    act(() => {
      result.current.toggle('logs');
    });
    act(() => {
      result.current.setQuery('nothing matches this');
      result.current.setFilter('restart');
    });
    expect(result.current.groups).toEqual([]);

    act(() => {
      result.current.clear();
    });

    expect(result.current).toMatchObject({ query: '', filter: 'all', narrowed: false });
    expect(shape(result.current.groups).map((group) => [group.id, group.open])).toEqual([
      ['workflows', false],
      ['sessions', false],
      ['logs', true],
    ]);
  });
});
