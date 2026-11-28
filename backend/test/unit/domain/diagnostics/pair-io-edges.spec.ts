import { describe, expect, it } from 'vitest';

import { pairIoEdges } from '@domain/diagnostics';

describe('the edges of I/O of a chain — plan 18, B-13, S-39', () => {
  it('pairs each entry with the first exit of its kind after it, with the duration', () => {
    const pairs = pairIoEdges([
      { op: 'http.request' },
      { op: 'db.query' },
      { op: 'ws.inbound' },
      { op: 'ws.outbound', durationMs: 3 },
      { op: 'ws.outbound', durationMs: 9 },
      { op: 'engine.input' },
      { op: 'engine.output', durationMs: 900 },
      { op: 'http.response', durationMs: 1_200 },
    ]);

    expect(pairs).toEqual([
      { op: 'http.request', start: 0, end: 7, durationMs: 1_200 },
      { op: 'ws.inbound', start: 2, end: 3, durationMs: 3 },
      { op: 'engine.input', start: 5, end: 6, durationMs: 900 },
    ]);
  });

  it('marks an entry with no exit as pending — the operation left hanging', () => {
    expect(
      pairIoEdges([{ op: 'engine.input' }, { op: 'engine.output' }, { op: 'engine.input' }]),
    ).toEqual([
      { op: 'engine.input', start: 0, end: 1 },
      { op: 'engine.input', start: 2, end: null },
    ]);
  });

  it('closes nothing with an exit that had no entry, and ignores lines with no edge', () => {
    expect(pairIoEdges([{ op: 'ws.outbound' }, {}, { op: 'nest' }])).toEqual([]);
  });

  it('closes two entries of the same kind in order', () => {
    expect(
      pairIoEdges([
        { op: 'http.request' },
        { op: 'http.request' },
        { op: 'http.response', durationMs: 1 },
        { op: 'http.response', durationMs: 2 },
      ]),
    ).toEqual([
      { op: 'http.request', start: 0, end: 2, durationMs: 1 },
      { op: 'http.request', start: 1, end: 3, durationMs: 2 },
    ]);
  });
});
