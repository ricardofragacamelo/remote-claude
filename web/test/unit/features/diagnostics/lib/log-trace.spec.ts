import { describe, expect, it } from 'vitest';

import { layerOf, traceChain } from '@/features/diagnostics/lib/log-trace';
import { anEntry } from '../../../../support/logs';

describe('the chain of a trace — plan 18, B-20, S-72', () => {
  it('places each operation in its layer', () => {
    expect(layerOf('http.request')).toBe('edge');
    expect(layerOf('ws.inbound')).toBe('edge');
    expect(layerOf('db.query')).toBe('database');
    expect(layerOf('engine.input')).toBe('engine');
    expect(layerOf('session.start')).toBe('application');
    expect(layerOf(undefined)).toBe('application');
  });

  it('groups by layer, draws each pair on the span, and says what hangs and what failed', () => {
    const entries = [
      anEntry(0, { op: 'http.request' }),
      anEntry(1, { op: 'session.start' }),
      anEntry(2, { op: 'engine.input' }),
      anEntry(4, { op: 'http.response', level: 'error', durationMs: 4000 }),
    ];
    const chain = traceChain({
      traceId: 't1',
      entries,
      pairs: [
        {
          op: 'http.request',
          startCursor: 'e7.0',
          endCursor: 'e7.4',
          durationMs: 4000,
          pending: false,
        },
        { op: 'engine.input', startCursor: 'e7.2', endCursor: null, pending: true },
        { op: 'ws.inbound', startCursor: 'e7.404', endCursor: 'e7.405', pending: false },
      ],
    });

    expect(chain.layers.map((group) => group.layer)).toEqual(['edge', 'application', 'engine']);
    expect(chain.spanMs).toBe(4000);
    expect(chain.errors).toBe(1);
    expect(chain.pending).toBe(1);
    expect(chain.bars[0]).toMatchObject({ offset: 0, width: 100, durationMs: 4000 });
    expect(chain.bars[1]).toMatchObject({
      layer: 'engine',
      pending: true,
      offset: 50,
      width: 50,
      durationMs: null,
    });
    expect(chain.bars[2]).toMatchObject({ width: 1 });
  });

  it('is empty for a trace the buffer does not hold', () => {
    expect(traceChain({ traceId: 't', entries: [], pairs: [] })).toMatchObject({
      layers: [],
      bars: [],
      spanMs: 0,
    });
  });
});
