import { describe, expect, it, vi } from 'vitest';

import { DEFAULT_USAGE_SEARCH } from '@/features/usage/lib/usage-search';
import { rowActions, rowName } from '@/features/usage/lib/usage-rows';
import type { UsageNavigation } from '@/features/usage/lib/usage-view';
import { aRow } from '../../../../support/usage';
import { translator } from '../../../../support/render';

const t = translator('en') as never;
const context = { locale: 'en', timeZone: 'UTC', t };

function navigation(): UsageNavigation {
  return {
    openFolder: vi.fn(),
    openConversation: vi.fn(),
    openSession: vi.fn(),
    openConversationDetail: vi.fn(),
  };
}

describe('the rows of a breakdown — plan 16, B-17', () => {
  it('names each dimension its own way', () => {
    expect(rowName(aRow(), 'folder', context)).toEqual({
      short: 'alpha',
      full: '/home/u/projects/alpha',
    });
    expect(rowName(aRow({ folder: null }), 'folder', context).short).toBe('model-a');
    const session = rowName(aRow(), 'session', context);
    expect(session.short.replaceAll('\u202f', ' ')).toBe('Sep 24, 2026, 12:00 PM · model-a');
    expect(session.full.replaceAll('\u202f', ' ')).toBe(
      'Sep 24, 2026, 12:00 PM · model-a in /home/u/projects/alpha',
    );
    expect(
      rowName(aRow({ startedAt: null, model: null, folder: null }), 'session', context),
    ).toEqual({
      short: 'row-1 · no model',
      full: 'row-1 · no model',
    });
    expect(rowName(aRow({ title: null }), 'conversation', context)).toEqual({
      short: 'conv_012',
      full: 'conv_0123456789',
    });
    expect(
      rowName(aRow({ title: null, conversationId: null }), 'conversation', context).short,
    ).toBe('row-1');
    expect(rowName(aRow({ model: null }), 'model', context).short).toBe('row-1');
  });

  it('filters by a folder or by a model, as the first action of those rows', () => {
    const onSearch = vi.fn();
    const nav = navigation();
    const [folder, open] = rowActions(aRow(), 'folder', {
      search: DEFAULT_USAGE_SEARCH,
      onSearch,
      navigation: nav,
    });

    folder?.run();
    expect(onSearch).toHaveBeenCalledWith({
      ...DEFAULT_USAGE_SEARCH,
      folder: '/home/u/projects/alpha',
    });
    open?.run();
    expect(nav.openFolder).toHaveBeenCalledWith('/home/u/projects/alpha');

    const [model] = rowActions(aRow(), 'model', {
      search: DEFAULT_USAGE_SEARCH,
      onSearch,
      navigation: nav,
    });
    model?.run();
    expect(onSearch).toHaveBeenLastCalledWith({ ...DEFAULT_USAGE_SEARCH, model: ['model-a'] });
    expect(
      rowActions(aRow({ model: null }), 'model', {
        search: DEFAULT_USAGE_SEARCH,
        onSearch,
        navigation: nav,
      })[0]?.available(),
    ).toBe(false);
  });

  it('opens the detail and the conversation of a session or a conversation, only when they are known', () => {
    const onSearch = vi.fn();
    const nav = navigation();
    const actionContext = { search: DEFAULT_USAGE_SEARCH, onSearch, navigation: nav };
    const [detail, conversation] = rowActions(aRow(), 'session', actionContext);

    detail?.run();
    expect(nav.openSession).toHaveBeenCalledWith('sess_1');
    conversation?.run();
    expect(nav.openConversation).toHaveBeenCalledWith('/home/u/projects/alpha', 'conv_0123456789');

    const [conversationDetail] = rowActions(aRow(), 'conversation', actionContext);
    conversationDetail?.run();
    expect(nav.openConversationDetail).toHaveBeenCalledWith('claude', 'conv_0123456789');

    const bare = aRow({ sessionId: null, engine: null, conversationId: null, folder: null });
    const actions = rowActions(bare, 'session', actionContext);
    expect(actions.map((each) => each.available())).toEqual([false, false, false, false]);
    for (const each of actions) each.run();
    expect(rowActions(bare, 'conversation', actionContext)[0]?.available()).toBe(false);
    rowActions(bare, 'folder', actionContext)[0]?.run();
    expect(onSearch).toHaveBeenLastCalledWith({ ...DEFAULT_USAGE_SEARCH, folder: undefined });
    expect(nav.openFolder).not.toHaveBeenCalled();
    expect(nav.openSession).toHaveBeenCalledTimes(1);
  });
});
