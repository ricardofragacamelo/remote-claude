import { describe, expect, it } from 'vitest';

import { aTerminal } from '../../../support/builders/terminal.builder';
import { FixedClock } from '../../../support/fakes/fixed-clock';
import { A_CONNECTION, aRecordingTrail } from '../../../support/fakes/recording-terminal-trail';

const NOW = new Date('2026-11-26T12:00:00.000Z');

describe('TerminalTrail — plan 12, B-12, D-03', () => {
  it('records opened and attached with the connection, and never anything typed', async () => {
    const { trail, writer } = aRecordingTrail(new FixedClock(NOW));
    const terminal = aTerminal();

    await trail.opened(terminal, A_CONNECTION);
    await trail.attached(terminal, { connectionId: 'c2', clientKind: 'web', address: null });

    expect(writer.kinds()).toEqual(['terminal.opened', 'terminal.attached']);
    expect(writer.written[0]?.at).toEqual(terminal.startedAt);
    expect(writer.written[1]).toMatchObject({
      at: NOW,
      details: { connectionId: 'c2', clientKind: 'web', address: null },
    });
    expect(Object.keys(writer.written[0]?.details ?? {}).sort()).toEqual([
      'address',
      'clientKind',
      'cols',
      'connectionId',
      'folder',
      'profile',
      'rows',
      'shell',
    ]);
  });

  it('never reports a negative duration, even with a clock set back', async () => {
    const terminal = aTerminal();
    const { trail, writer } = aRecordingTrail(
      new FixedClock(new Date(terminal.startedAt.getTime() - 5_000)),
    );

    trail.closed(terminal, {
      code: 0,
      signal: null,
      reason: 'processExited',
      bytesIn: 1,
      bytesOut: 2,
    });
    await Promise.resolve();

    expect(writer.written[0]?.details).toMatchObject({ durationMs: 0 });
  });
});
