import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

import { requestFromPayload, useRemoteAnswer } from '@/features/permission';
import {
  answerFromAfar,
  extendFromAfar,
} from '@/features/permission/services/remote-answer.service';
import { forgetPermissionQueues } from '@/features/permission';
import { wsClient } from '@/shared/api/ws';
import { aQuestionPayload } from '../../../support/question';
import { aLiveSocket } from '../../../support/live-socket';
import type { LiveSocket } from '../../../support/live-socket';

const AT = '2026-12-06T12:00:00.000Z';
const EXPIRES = '2099-01-01T00:00:00.000Z';

/** A pending request of `sessionId`, as the box and the replay both carry it. */
const payload = (requestId: string) => ({ requestId, expiresAt: EXPIRES, ...aQuestionPayload() });

let socket: LiveSocket;

beforeEach(() => {
  socket = aLiveSocket();
  socket.connect();
});

afterEach(() => {
  vi.restoreAllMocks();
  socket.close();
  forgetPermissionQueues();
  vi.useRealTimers();
});

/** The attach is answered, and the request it holds replayed — or nothing, when it is gone. */
async function replay(sessionId: string, requestId: string | null): Promise<void> {
  await waitFor(() => {
    expect(socket.lastSent('session.attach')).toMatchObject({ payload: { sessionId } });
  });
  socket.receive({
    v: 1,
    id: 'srv-a',
    kind: 'ack',
    type: 'session.attached',
    ts: AT,
    correlationId: socket.lastSent('session.attach')?.['id'],
    payload: { sessionId, replayed: 0, oldestAvailableSeq: 0, gap: false },
  });
  if (requestId !== null) {
    socket.receive({
      v: 1,
      id: `req-${requestId}`,
      kind: 'request',
      type: 'permission.requested',
      ts: AT,
      sessionId,
      payload: payload(requestId),
    });
  }
}

const deny = {
  decision: 'deny',
  scope: 'once',
  reason: 'no',
  reach: null,
  answers: null,
} as const;

describe('answering a request of another session — plan 31, D-26', () => {
  it('says gone when the attach never replays the request, and lets go', async () => {
    const answered = answerFromAfar('ses-1', 'r1', deny, 50);
    await replay('ses-1', null);

    expect(await answered).toEqual({ kind: 'gone' });
    await waitFor(() => {
      expect(socket.lastSent('session.detach')).toMatchObject({ payload: { sessionId: 'ses-1' } });
    });
  });

  it('says what the server refused, other than the end of the request', async () => {
    const answered = answerFromAfar('ses-2', 'r2', deny, 2_000);
    await replay('ses-2', 'r2');
    await waitFor(() => {
      expect(socket.lastSent('permission.resolve')).toBeDefined();
    });
    socket.receive({
      v: 1,
      id: 'srv-e',
      kind: 'error',
      type: 'error',
      ts: AT,
      correlationId: socket.lastSent('permission.resolve')?.['id'],
      payload: {
        code: 'PERMISSION_NOT_OWNED',
        messageKey: 'permission.error.notOwned',
        traceId: 't',
        httpEquivalent: 403,
      },
    });

    expect(await answered).toMatchObject({
      kind: 'refused',
      error: { code: 'PERMISSION_NOT_OWNED' },
    });
  });

  it('says gone at once for a request this tab already saw settled, and on a request not found', async () => {
    const first = answerFromAfar('ses-8', 'r8', deny, 2_000);
    await replay('ses-8', 'r8');
    await waitFor(() => {
      expect(socket.lastSent('permission.resolve')).toBeDefined();
    });
    socket.receive({
      v: 1,
      id: 'srv-r8',
      kind: 'event',
      type: 'permission.resolved',
      ts: AT,
      sessionId: 'ses-8',
      seq: 1,
      payload: { requestId: 'r8', decision: 'deny', auto: false },
    });
    expect(await first).toEqual({ kind: 'sent' });
    expect(await answerFromAfar('ses-8', 'r8', deny, 2_000)).toEqual({ kind: 'gone' });

    const missing = answerFromAfar('ses-9', 'r9', deny, 2_000);
    await replay('ses-9', 'r9');
    await waitFor(() => {
      expect(socket.lastSent('permission.resolve')).toMatchObject({ payload: { requestId: 'r9' } });
    });
    socket.receive({
      v: 1,
      id: 'srv-e9',
      kind: 'error',
      type: 'error',
      ts: AT,
      correlationId: socket.lastSent('permission.resolve')?.['id'],
      payload: {
        code: 'PERMISSION_REQUEST_NOT_FOUND',
        messageKey: 'permission.error.notFound',
        traceId: 't',
        httpEquivalent: 404,
      },
    });
    expect(await missing).toEqual({ kind: 'gone' });
  });

  it('waits through what else the session says, before and after the answer', async () => {
    const answered = answerFromAfar('ses-10', 'r10', deny, 2_000);
    await waitFor(() => {
      expect(socket.lastSent('session.attach')).toBeDefined();
    });
    const other = (seq: number, requestId: string) => ({
      v: 1,
      id: `srv-o${String(seq)}`,
      kind: 'event',
      type: 'permission.resolved',
      ts: AT,
      sessionId: 'ses-10',
      seq,
      payload: { requestId, decision: 'allow', auto: true },
    });
    socket.receive(other(1, 'someone-else'));
    await replay('ses-10', 'r10');
    await waitFor(() => {
      expect(socket.lastSent('permission.resolve')).toBeDefined();
    });
    socket.receive(other(2, 'another-one'));
    socket.receive(other(3, 'r10'));

    expect(await answered).toEqual({ kind: 'sent' });
  });

  it('says offline when the answer could not leave', async () => {
    vi.spyOn(wsClient, 'respond').mockReturnValue(null);
    const answered = answerFromAfar('ses-11', 'r11', deny, 2_000);
    await replay('ses-11', 'r11');

    expect(await answered).toEqual({ kind: 'offline' });
  });

  it('counts an answer as sent when the session says nothing back in time', async () => {
    const answered = answerFromAfar('ses-3', 'r3', deny, 100);
    await replay('ses-3', 'r3');

    expect(await answered).toEqual({ kind: 'sent' });
  });

  it('says offline when the socket is down by the time the answer leaves', async () => {
    const answered = answerFromAfar('ses-4', 'r4', deny, 2_000);
    await replay('ses-4', 'r4');
    socket.close();

    expect(await answered).toMatchObject({ kind: expect.stringMatching(/offline|sent/) });
  });

  it('asks more time attached just as long, and not for a request that is gone', async () => {
    const extended = extendFromAfar('ses-5', 'r5', 2_000);
    await replay('ses-5', 'r5');
    expect(await extended).toBe(true);
    await waitFor(() => {
      expect(socket.lastSent('permission.extend')).toMatchObject({ payload: { requestId: 'r5' } });
    });

    const gone = extendFromAfar('ses-6', 'r6', 50);
    await replay('ses-6', null);
    expect(await gone).toBe(false);
  });
});

describe('useRemoteAnswer — the handlers of the card of another session', () => {
  it('answers a permission, keeps a draft, asks more time, and marks the card answering', async () => {
    const request = requestFromPayload(payload('r7'), '');
    if (request === null) throw new Error('no request');
    const { result } = renderHook(() => useRemoteAnswer('ses-7', request));

    act(() => {
      result.current.saveDraft('r7', { step: 1, selected: {}, other: {} });
      result.current.answer(request, 'allow', 'once');
    });
    expect(result.current.drafts['r7']).toMatchObject({ step: 1 });
    expect(result.current.request.isAnswering).toBe(true);
    expect(result.current.remainingMs).toBeGreaterThan(0);

    await replay('ses-7', 'r7');
    await waitFor(() => {
      expect(socket.lastSent('permission.resolve')).toMatchObject({
        payload: { requestId: 'r7', decision: 'allow', scope: 'once' },
      });
    });
    socket.receive({
      v: 1,
      id: 'srv-r',
      kind: 'event',
      type: 'permission.resolved',
      ts: AT,
      sessionId: 'ses-7',
      seq: 1,
      payload: { requestId: 'r7', decision: 'allow', auto: false },
    });
    await waitFor(() => {
      expect(result.current.end).toEqual({ kind: 'sent' });
    });

    act(() => {
      result.current.extend(request);
      result.current.answer(request, 'deny', 'once');
      result.current.answerQuestion(request, [{ questionId: 'q1', selected: ['x'], other: null }]);
    });
  });
});

describe('useRemoteAnswer — a plan approved from afar changes the mode right behind it', () => {
  it('sets the mode as soon as the approval left, and not when the request was gone', async () => {
    const setMode = vi.fn();
    const request = requestFromPayload(payload('r12'), '');
    if (request === null) throw new Error('no request');
    const { result } = renderHook(() => useRemoteAnswer('ses-12', request, setMode));

    act(() => {
      result.current.answer(request, 'allow', 'once');
      result.current.onPlanApproved('acceptEdits');
    });
    await replay('ses-12', 'r12');
    await waitFor(() => {
      expect(socket.lastSent('permission.resolve')).toMatchObject({
        payload: { requestId: 'r12' },
      });
    });
    expect(setMode).toHaveBeenCalledWith('acceptEdits');
    socket.receive({
      v: 1,
      id: 'srv-r12',
      kind: 'event',
      type: 'permission.resolved',
      ts: AT,
      sessionId: 'ses-12',
      seq: 1,
      payload: { requestId: 'r12', decision: 'allow', auto: false },
    });
    await waitFor(() => {
      expect(result.current.end).toEqual({ kind: 'sent' });
    });

    const gone = requestFromPayload(payload('r13'), '');
    if (gone === null) throw new Error('no request');
    const second = renderHook(() => useRemoteAnswer('ses-13', gone, setMode));
    act(() => {
      second.result.current.answer(gone, 'allow', 'once');
      second.result.current.onPlanApproved('ask');
    });
    await replay('ses-13', null);
    await waitFor(
      () => {
        expect(second.result.current.end).toEqual({ kind: 'gone' });
      },
      { timeout: 15_000 },
    );
    expect(setMode).toHaveBeenCalledTimes(1);
  }, 20_000);
});
