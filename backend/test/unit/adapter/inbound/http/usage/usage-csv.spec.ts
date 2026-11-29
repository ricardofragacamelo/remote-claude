import { describe, expect, it } from 'vitest';

import {
  BOM,
  headerOf,
  isoWithOffset,
  rowLine,
  textCell,
} from '@adapter/inbound/http/usage/usage-csv';
import type { ExportRow } from '@application/usage';
import { usd } from '../../../../../support/usage/usage-fixtures';

const INSTANT = new Date('2026-11-30T02:30:00.000Z');

/** A row of an export, every field a test does not care about filled in. */
function aRow(overrides: Partial<ExportRow> = {}): ExportRow {
  return {
    completedAt: INSTANT,
    day: null,
    turnId: 'turn-1',
    sessionId: 'session-1',
    engine: 'claude',
    conversationId: 'conv-1',
    folder: '/srv/app',
    model: 'opus',
    outcome: 'completed',
    costBasis: 'exact',
    turns: 1,
    tokens: { inputTokens: 10, outputTokens: 20 },
    cost: usd('0.5'),
    ...overrides,
  };
}

describe('textCell — RFC 4180 and formula neutralisation', () => {
  it('leaves a plain value as it is', () => {
    expect(textCell('/srv/app')).toBe('/srv/app');
    expect(textCell('')).toBe('');
  });

  it.each([
    ['a comma', '/srv/a,b', '"/srv/a,b"'],
    ['a quote', 'say "hi"', '"say ""hi"""'],
    ['a line feed', 'a\nb', '"a\nb"'],
    ['a carriage return inside', 'a\rb', '"a\rb"'],
  ])('quotes a cell with %s, doubling its quotes — S-49', (_case, value, expected) => {
    expect(textCell(value)).toBe(expected);
  });

  it.each([
    ['=', '=SUM(A1)', "'=SUM(A1)"],
    ['+', '+1', "'+1"],
    ['-', '-1', "'-1"],
    ['@', '@cmd', "'@cmd"],
    ['a tab', '\tx', "'\tx"],
  ])('neutralises a cell starting with %s — S-50', (_case, value, expected) => {
    expect(textCell(value)).toBe(expected);
  });

  it('neutralises and quotes a cell starting with a carriage return — S-50', () => {
    expect(textCell('\r=1')).toBe(`"'\r=1"`);
  });

  it('neutralises a formula that also has a comma, then quotes it — S-49, S-50', () => {
    expect(textCell('=HYPERLINK("x",1)')).toBe(`"'=HYPERLINK(""x"",1)"`);
  });

  it('does not neutralise a sign in the middle of a value', () => {
    expect(textCell('a-b=c')).toBe('a-b=c');
  });
});

describe('isoWithOffset — instants with the offset of the zone — S-49', () => {
  it.each([
    ['America/Sao_Paulo', '2026-11-29T23:30:00.000-03:00'],
    ['UTC', '2026-11-30T02:30:00.000+00:00'],
    ['Asia/Kathmandu', '2026-11-30T08:15:00.000+05:45'],
  ])('writes the instant in %s', (timeZone, expected) => {
    expect(isoWithOffset(INSTANT, timeZone)).toBe(expected);
  });

  it('keeps the milliseconds, and reuses the formatter of a zone already seen', () => {
    const instant = new Date('2026-01-01T00:00:00.123Z');

    expect(isoWithOffset(instant, 'UTC')).toBe('2026-01-01T00:00:00.123+00:00');
    expect(isoWithOffset(instant, 'UTC')).toBe('2026-01-01T00:00:00.123+00:00');
  });
});

describe('the header and the rows of an export — S-49', () => {
  it('names every column of a turn export, ended by CRLF', () => {
    expect(headerOf('turn')).toBe(
      'completedAt,turnId,sessionId,engine,conversationId,folder,model,outcome,costBasis,' +
        'inputTokens,outputTokens,cacheReadTokens,cacheWriteTokens,reasoningTokens,webSearches,' +
        'costUsd\r\n',
    );
  });

  it('names every column of a day export', () => {
    expect(headerOf('day')).toBe(
      'day,folder,model,turns,inputTokens,outputTokens,cacheReadTokens,cacheWriteTokens,' +
        'reasoningTokens,webSearches,costUsd\r\n',
    );
  });

  it('writes a turn with its instant in the zone, absent categories as empty cells', () => {
    expect(rowLine(aRow(), 'turn', 'America/Sao_Paulo')).toBe(
      '2026-11-29T23:30:00.000-03:00,turn-1,session-1,claude,conv-1,/srv/app,opus,completed,' +
        'exact,10,20,,,,,0.500000\r\n',
    );
  });

  it('writes empty cells for a turn with no instant, no ids and no cost', () => {
    const row = aRow({
      completedAt: null,
      turnId: null,
      sessionId: null,
      engine: null,
      conversationId: null,
      outcome: null,
      costBasis: null,
      tokens: {},
      cost: null,
    });

    expect(rowLine(row, 'turn', 'UTC')).toBe(',,,,,/srv/app,opus,,,,,,,,,\r\n');
  });

  it('neutralises and quotes a hostile folder in a turn row — S-49, S-50', () => {
    expect(rowLine(aRow({ folder: '=cmd,"x"' }), 'turn', 'UTC')).toContain(`"'=cmd,""x"""`);
  });

  it('writes a day with its turns, every category it has and its cost', () => {
    const row = aRow({
      day: '2026-11-29',
      completedAt: null,
      turns: 3,
      tokens: {
        inputTokens: 1,
        outputTokens: 2,
        cacheReadTokens: 3,
        cacheWriteTokens: 4,
        reasoningTokens: 5,
        webSearches: 0,
      },
    });

    expect(rowLine(row, 'day', 'UTC')).toBe('2026-11-29,/srv/app,opus,3,1,2,3,4,5,0,0.500000\r\n');
  });

  it('writes a day with no day and no cost as empty cells', () => {
    expect(rowLine(aRow({ day: null, cost: null, tokens: {} }), 'day', 'UTC')).toBe(
      ',/srv/app,opus,1,,,,,,,\r\n',
    );
  });

  it('opens the file with a UTF-8 byte order mark', () => {
    expect(BOM).toBe('﻿');
  });
});
