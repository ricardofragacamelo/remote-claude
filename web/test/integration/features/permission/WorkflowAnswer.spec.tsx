import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import {
  forgetPermissionQueues,
  PermissionOutcomeLine,
  PermissionRequestCard,
  usePermissionQueue,
} from '@/features/permission';
import { setAccessToken } from '@/shared/api/credentials';
import { wsClient } from '@/shared/api/ws';
import { render, translator } from '../../../support/render';
import { installFakeWebSocket } from '../../../support/fake-websocket';
import type { InstalledWebSocket } from '../../../support/fake-websocket';
import { aQuestionPayload, anInteraction } from '../../../support/question';

const t = translator('en');
const SESSION = '01J0ABCDEFGHJKMNPQRSTVWXYZ';
const NOW = new Date('2026-12-12T12:00:00.000Z');

const QUESTION = [
  {
    id: 'q1',
    header: 'Packages',
    prompt: 'Which package manager?',
    multiSelect: false,
    options: [
      { label: 'pnpm', description: 'the lockfile' },
      { label: 'npm', description: 'the default' },
    ],
  },
];

const readyFrame = {
  v: 1,
  id: 'srv-0',
  kind: 'ack',
  type: 'connection.ready',
  ts: NOW.toISOString(),
  payload: { connectionId: 'c1', serverVersion: '1', limits: {} },
};

/** The pending requests of a session, as the conversation draws them. */
function Pending(): React.JSX.Element {
  const queue = usePermissionQueue(SESSION);

  return (
    <ul>
      {queue.pending.map((request) => (
        <PermissionRequestCard
          key={request.requestId}
          request={request}
          remainingMs={queue.remainingMs[request.requestId] ?? 0}
          onAnswer={queue.answer}
          onExtend={queue.extend}
          question={{
            drafts: queue.drafts,
            onDraft: queue.saveDraft,
            onSubmit: queue.answerQuestion,
            onDecline: queue.declineQuestion,
          }}
        />
      ))}
    </ul>
  );
}

describe('a question a workflow answers, on the web — plan 35, B-21', () => {
  let sockets: InstalledWebSocket;

  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true, now: NOW });
    forgetPermissionQueues();
    setAccessToken('token-1');
    sockets = installFakeWebSocket();
  });

  afterEach(() => {
    wsClient.close();
    setAccessToken(null);
    vi.useRealTimers();
  });

  const user = () => userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

  let seq = 0;

  function receive(type: string, kind: string, payload: Record<string, unknown>): void {
    seq += 1;
    act(() => {
      sockets.latest.receive({
        v: 1,
        id: `frame-${String(seq)}`,
        kind,
        type,
        ts: NOW.toISOString(),
        sessionId: SESSION,
        ...(kind === 'event' ? { seq } : {}),
        payload,
      });
    });
  }

  function opened(extra: Record<string, unknown> = {}): HTMLElement {
    const { container } = render(<Pending />);
    act(() => {
      wsClient.connect();
      sockets.latest.open();
      sockets.latest.receive(readyFrame);
    });
    receive('permission.requested', 'request', {
      requestId: 'req-q',
      expiresAt: new Date(NOW.getTime() + 180_000).toISOString(),
      ...aQuestionPayload({ interaction: anInteraction(QUESTION) }),
      ...extra,
    });
    return container;
  }

  const card = (): HTMLElement =>
    screen.getByRole('listitem', { name: t('permission.question.label') });
  const submit = (): HTMLElement =>
    screen.getByRole('button', { name: t('permission.question.submit') });

  it('says the workflow is answering, and the person may still answer first — S-102', async () => {
    const container = opened({ handledBy: { workflowId: 'w', workflowName: 'deps' } });

    expect(within(card()).getByRole('status')).toHaveTextContent(
      t('permission.workflow.handling', { workflow: 'deps' }),
    );
    await user().click(screen.getByRole('radio', { name: /^pnpm/ }));
    await user().click(submit());
    expect(
      sockets.latest.frames().filter((sent) => sent['type'] === 'permission.resolve'),
    ).toHaveLength(1);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('turns the same card into the person`s, the recommendation chosen already — S-103', async () => {
    const container = opened({ handledBy: { workflowId: 'w', workflowName: 'deps' } });

    receive('permission.handedOver', 'event', {
      requestId: 'req-q',
      reason: 'lowConfidence',
      expiresAt: new Date(NOW.getTime() + 600_000).toISOString(),
      recommendation: {
        answers: [{ questionId: 'q1', selected: ['pnpm'] }],
        why: 'the lockfile is **pnpm**',
        confidence: 'low',
      },
    });

    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(within(card()).queryByRole('status')).toBeNull();
    const advice = within(card()).getByRole('region', {
      name: t('permission.workflow.recommended'),
    });
    expect(advice).toHaveTextContent(t('permission.handedOver.lowConfidence'));
    expect(advice).toHaveTextContent('pnpm');
    expect(advice).toHaveTextContent(t('permission.confidence.low'));
    // The why is the agent's text: shown as it was written, never as markup (S-106).
    expect(advice).toHaveTextContent('the lockfile is **pnpm**');
    expect(advice.querySelector('strong')).toBeNull();
    expect(screen.getByRole('radio', { name: /^pnpm/ })).toBeChecked();
    expect(submit()).toBeEnabled();
    await user().click(submit());
    expect(
      sockets.latest.frames().find((sent) => sent['type'] === 'permission.resolve'),
    ).toMatchObject({ payload: { answers: [{ questionId: 'q1', selected: ['pnpm'] }] } });
    expect(await axe(container)).toHaveNoViolations();
  });

  it('names the workflows that conflicted, and draws a replay already handed back — S-103', () => {
    opened({ handedOver: { reason: 'conflict' } });

    expect(within(card()).getByRole('region')).toHaveTextContent(
      t('permission.handedOver.conflict', { workflows: '' }).split('—')[0]!.trim(),
    );
    receive('permission.handedOver', 'event', {
      requestId: 'req-q',
      reason: 'conflict',
      expiresAt: new Date(NOW.getTime() + 600_000).toISOString(),
      conflict: [
        { workflowId: 'a', workflowName: 'deps' },
        { workflowId: 'b', workflowName: 'tools' },
      ],
    });
    expect(within(card()).getByRole('region')).toHaveTextContent('deps, tools');
  });

  it('ignores a hand-over of a request it does not show', () => {
    opened();

    receive('permission.handedOver', 'event', {
      requestId: 'other',
      reason: 'unsure',
      expiresAt: NOW.toISOString(),
    });

    expect(within(card()).queryByRole('region')).toBeNull();
  });
});

describe('the reasons and the line of an answer — plan 35, S-104, S-105', () => {
  it.each(['en', 'pt-BR'] as const)('says every reason in %s', (language) => {
    const words = translator(language);
    for (const reason of [
      'unsure',
      'lowConfidence',
      'invalidAnswer',
      'invalidOutput',
      'timeout',
      'failed',
      'conflict',
    ]) {
      expect(words(`permission.handedOver.${reason}`, { workflows: 'a' })).not.toContain(
        'permission.',
      );
    }
  });

  it('says a question was answered by the workflow, with its run a link away — S-105', () => {
    render(
      <PermissionOutcomeLine
        outcome={{
          requestId: 'req-q',
          decision: 'allow',
          auto: true,
          via: 'workflow',
          answeredBy: { workflowId: 'w', workflowName: 'deps', runId: 'run-1', step: 'answer' },
          resolvedBy: 'auth|owner',
          resolvedFrom: null,
          toolUseId: 'toolu-q',
          answeredHere: false,
          interaction: null,
          answers: null,
        }}
      />,
    );

    expect(screen.getByRole('link', { name: t('permission.workflow.openRun') })).toHaveAttribute(
      'href',
      '/workflows/runs/run-1',
    );
  });
});
