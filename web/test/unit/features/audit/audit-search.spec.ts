import { describe, expect, it } from 'vitest';

import {
  effectiveGroup,
  isFiltered,
  readAuditSearch,
  withoutFilter,
} from '@/features/audit/lib/audit-search';

const ULID = '01J0ABCDEFGHJKMNPQRSTVWXYZ';

/** The search of `/audit` — plan 14, B-17. */
describe('readAuditSearch', () => {
  it('reads every field of a link, so the link reproduces the screen — S-76', () => {
    expect(
      readAuditSearch({
        q: 'rm -rf',
        session: ULID,
        folder: '/srv/app',
        kind: 'shell',
        tool: 'Bash',
        rule: 'r1',
        decision: 'allowed,denied',
        outcome: ['failed'],
        preset: 'today',
        types: 'invocations',
        group: 'turn',
        sort: 'duration',
        order: 'asc',
        view: 'v1',
        open: ULID,
      }),
    ).toEqual({
      q: 'rm -rf',
      session: ULID,
      folder: '/srv/app',
      kind: 'shell',
      tool: 'Bash',
      rule: 'r1',
      decision: ['allowed', 'denied'],
      outcome: ['failed'],
      preset: 'today',
      types: 'invocations',
      group: 'turn',
      sort: 'duration',
      order: 'asc',
      view: 'v1',
      open: ULID,
    });
  });

  it('drops what is malformed field by field, and keeps the rest — S-77', () => {
    expect(
      readAuditSearch({
        q: 'rm',
        session: 'not-a-session',
        decision: 'allowed,exploded,allowed',
        outcome: 42,
        preset: 'forever',
        from: 'yesterday',
        to: '2026-12-05T10:00:00Z',
        sort: 'loudness',
        folder: '   ',
        group: ['session'],
      }),
    ).toEqual({ decision: ['allowed'], to: '2026-12-05T10:00:00Z' });
  });

  it('opens the links of before — sessionId, toolName and ruleId', () => {
    expect(readAuditSearch({ sessionId: ULID, toolName: 'Bash', ruleId: 'r1' })).toEqual({
      session: ULID,
      tool: 'Bash',
      rule: 'r1',
    });
  });

  it('refuses a text past its ceiling', () => {
    expect(readAuditSearch({ folder: 'x'.repeat(5_000) })).toEqual({});
  });
});

describe('the filters of a search', () => {
  it('says whether any filter is on, and takes one or all away', () => {
    const search = readAuditSearch({ kind: 'shell', q: 'pnpm test', group: 'kind' });

    expect(isFiltered(search)).toBe(true);
    expect(withoutFilter(search, 'kind')).toEqual({ q: 'pnpm test', group: 'kind' });
    expect(withoutFilter(search, 'all')).toEqual({ group: 'kind' });
    expect(isFiltered(withoutFilter(search, 'all'))).toBe(false);
  });

  it('sorting by another key turns grouping off, except by the same key — S-159', () => {
    expect(effectiveGroup({ group: 'session' })).toBe('session');
    expect(effectiveGroup({ group: 'session', sort: 'duration' })).toBe('none');
    expect(effectiveGroup({ group: 'folder', sort: 'folder' })).toBe('folder');
    expect(effectiveGroup({ group: 'kind', sort: 'kind' })).toBe('kind');
    expect(effectiveGroup({})).toBe('none');
  });
});
