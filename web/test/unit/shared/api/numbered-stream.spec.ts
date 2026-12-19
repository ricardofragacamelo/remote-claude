import { describe, expect, it, vi } from 'vitest';

import { openNumberedStream } from '@/shared/api/numbered-stream';
import type { NumberedStream } from '@/shared/api/numbered-stream';
import { FakeSubscriptionTransport } from '../../../support/fake-subscription-transport';

/** A stream whose answer is a `ticked` frame carrying `{ id }`, and whose events are `tick`. */
function aStream(transport = new FakeSubscriptionTransport(), staleOnOpen?: boolean) {
  const heard = { onEvent: vi.fn(), onStale: vi.fn() };
  const stream: NumberedStream = {
    open: 'tick.follow',
    close: 'tick.unfollow',
    idField: 'tickId',
    acknowledgement: (frame) =>
      frame.type === 'ticked' ? ((frame.payload as { id: string }).id ?? null) : null,
    eventOf: (frame) => (frame.type === 'tick' ? (frame.payload as { id: string }).id : null),
    ...heard,
    ...(staleOnOpen === undefined ? {} : { staleOnOpen }),
  };
  const stop = openNumberedStream(stream, transport);
  return { transport, heard, stop };
}

function answer(transport: FakeSubscriptionTransport, id: string): void {
  const asked = transport.sentOf('tick.follow').at(-1);
  transport.receive({ kind: 'ack', type: 'ticked', correlationId: asked?.id, payload: { id } });
}

const tick = (seq: number, id = 's1') => ({ type: 'tick', seq, payload: { id } });

describe('a numbered stream of the socket — plan 31 D-03, plan 32 B-35', () => {
  it('asks once the socket is ready, and hands over its events in order', () => {
    const { transport, heard } = aStream();
    expect(transport.sentOf('tick.follow')).toHaveLength(0);

    transport.move('ready');
    transport.move('ready');
    answer(transport, 's1');
    transport.receive(tick(1));
    transport.receive(tick(2, 'other'));
    transport.receive({ type: 'tock', seq: 2, payload: { id: 's1' } });

    expect(transport.sentOf('tick.follow')).toHaveLength(1);
    expect(heard.onEvent).toHaveBeenCalledTimes(1);
    expect(heard.onStale).not.toHaveBeenCalled();
  });

  it('says it is stale at its first answer too when asked to — what was read before it may have moved (plan 37, D-64)', () => {
    const { transport, heard } = aStream(new FakeSubscriptionTransport(), true);
    transport.move('ready');
    expect(heard.onStale).not.toHaveBeenCalled();

    answer(transport, 's1');
    expect(heard.onStale).toHaveBeenCalledTimes(1);
    transport.receive(tick(1));
    expect(heard.onEvent).toHaveBeenCalledTimes(1);

    transport.move('closed');
    transport.move('ready');
    answer(transport, 's2');
    expect(heard.onStale).toHaveBeenCalledTimes(2);
  });

  it('says it is stale on a hole in the numbering, and on an answer to a stream asked again', () => {
    const { transport, heard } = aStream();
    transport.move('ready');
    answer(transport, 's1');
    transport.receive({ type: 'tick', payload: { id: 's1' } });
    expect(heard.onStale).toHaveBeenCalledTimes(1);

    transport.move('closed');
    transport.receive(tick(1));
    transport.move('ready');
    answer(transport, 's2');

    expect(heard.onStale).toHaveBeenCalledTimes(2);
    expect(heard.onEvent).not.toHaveBeenCalled();
  });

  it('closes the stream it holds when stopped, and hears nothing after', () => {
    const { transport, heard, stop } = aStream();
    transport.move('ready');
    answer(transport, 's1');

    stop();
    transport.receive(tick(1));

    expect(transport.sentOf('tick.unfollow')).toEqual([
      expect.objectContaining({ payload: { tickId: 's1' } }),
    ]);
    expect(heard.onEvent).not.toHaveBeenCalled();
    expect(transport.listeners.size).toBe(0);
    expect(transport.watchers.size).toBe(0);
  });

  it('stopped before the socket was ever ready, it sends nothing', () => {
    const { transport, stop } = aStream();

    stop();
    transport.move('ready');

    expect(transport.sent).toEqual([]);
  });

  it('stopped before its answer, closes the stream the answer opens — never an orphan on the server', () => {
    const { transport, heard, stop } = aStream();
    transport.move('ready');

    stop();
    transport.receive(tick(1));
    transport.receive({
      kind: 'ack',
      type: 'ticked',
      correlationId: 'not-ours',
      payload: { id: 'x' },
    });
    answer(transport, 's1');
    transport.move('closed');
    transport.move('ready');

    expect(transport.sentOf('tick.unfollow')).toEqual([
      expect.objectContaining({ payload: { tickId: 's1' } }),
    ]);
    expect(transport.sentOf('tick.follow')).toHaveLength(1);
    expect(heard.onEvent).not.toHaveBeenCalled();
    expect(transport.listeners.size).toBe(0);
  });

  it('stopped before its answer, lets go when the connection ends — the server forgot it', () => {
    const { transport, stop } = aStream();
    transport.move('ready');

    stop();
    transport.move('closed');
    transport.move('ready');

    expect(transport.sentOf('tick.unfollow')).toEqual([]);
    expect(transport.sentOf('tick.follow')).toHaveLength(1);
    expect(transport.listeners.size).toBe(0);
    expect(transport.watchers.size).toBe(0);
  });
});

describe('a numbered stream that names what it watches — plan 39, B-17', () => {
  function named(transport = new FakeSubscriptionTransport()) {
    const heard = { onEvent: vi.fn(), onStale: vi.fn(), onRefused: vi.fn() };
    const stop = openNumberedStream(
      {
        open: 'tick.follow',
        close: 'tick.unfollow',
        idField: 'tickId',
        payload: { of: 'c1' },
        acknowledgement: (frame) =>
          frame.type === 'ticked' ? ((frame.payload as { id: string }).id ?? null) : null,
        eventOf: (frame) => (frame.type === 'tick' ? (frame.payload as { id: string }).id : null),
        ...heard,
      },
      transport,
    );
    return { transport, heard, stop };
  }

  const refuse = (transport: FakeSubscriptionTransport) => {
    const asked = transport.sentOf('tick.follow').at(-1);
    transport.receive({
      kind: 'error',
      type: 'tick.follow',
      correlationId: asked?.id,
      payload: { code: 'GONE' },
    });
  };

  it('opens with what it names', () => {
    const { transport } = named();
    transport.move('ready');
    expect(transport.sentOf('tick.follow')[0]).toMatchObject({ payload: { of: 'c1' } });
  });

  it('says a refusal, asks nothing again until the socket comes back, and closes nothing — S-87', () => {
    const { transport, heard, stop } = named();
    transport.move('ready');
    refuse(transport);
    transport.move('ready');

    expect(heard.onRefused).toHaveBeenCalledOnce();
    expect(transport.sentOf('tick.follow')).toHaveLength(1);
    transport.move('closed');
    transport.move('ready');
    expect(transport.sentOf('tick.follow')).toHaveLength(2);
    stop();
    expect(transport.sentOf('tick.unfollow')).toHaveLength(0);
  });

  it('stopped while asked, a refusal ends it without closing anything', () => {
    const { transport, heard, stop } = named();
    transport.move('ready');
    stop();
    refuse(transport);

    expect(heard.onRefused).not.toHaveBeenCalled();
    expect(transport.sentOf('tick.unfollow')).toHaveLength(0);
    expect(transport.listeners.size).toBe(0);
  });
});
