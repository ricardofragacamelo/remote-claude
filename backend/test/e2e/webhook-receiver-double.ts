import { json, Router } from 'express';
import type { Request, Response } from 'express';

import type { Logger } from '@shared/logging/logger';
import { startWebhookReceiver } from '../support/webhook/webhook-receiver';
import type { ReceiverAnswer } from '../support/webhook/webhook-receiver';

/** Where the suite reads and steers the webhook receiver — on the scripted entry point only. */
export const WEBHOOK_RECEIVER_PATH = '/e2e/webhook-receiver';

/** The longest an answer may be held — a typo in a spec never parks a call for minutes. */
const MAX_DELAY_MS = 60_000;

/** A status of HTTP. */
function isStatus(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 100 && value <= 599;
}

/** A delay the receiver holds an answer for — absent is none. */
function isDelay(value: unknown): value is number | undefined {
  return value === undefined || (typeof value === 'number' && value >= 0 && value <= MAX_DELAY_MS);
}

/** Headers by name, each a string. */
function isHeaders(value: unknown): value is Record<string, string> | undefined {
  return (
    value === undefined ||
    (typeof value === 'object' &&
      value !== null &&
      Object.values(value).every((each) => typeof each === 'string'))
  );
}

/** An answer as the suite sent it, checked: a status of HTTP, strings, a bounded delay. */
function answerOf(body: unknown): ReceiverAnswer | null {
  const { status, body: text, headers, delayMs } = (body ?? {}) as Record<string, unknown>;
  const textual = text === undefined || typeof text === 'string';
  if (!isStatus(status) || !textual || !isDelay(delayMs) || !isHeaders(headers)) {
    return null;
  }
  return {
    status,
    ...(typeof text === 'string' ? { body: text } : {}),
    headers: headers ?? {},
    delayMs: delayMs ?? 0,
  };
}

/**
 * The destination of the webhooks of the hermetic run (plan 37, B-18): an HTTP server in the scripted
 * backend's own process, on `127.0.0.1` and the port the stack chose (`RC_E2E_WEBHOOK_RECEIVER_PORT`)
 * — the one the run's allowlist lists in its `webhooks:` section. The product's own caller reaches it
 * through the network stack, with the allowlist's checks, its headers and its redirects.
 *
 * - `GET /` — `{ origin }`, where it listens;
 * - `GET /calls` — every request it took, oldest first: method, path, headers, body;
 * - `DELETE /calls` — forgets them and the answers still queued;
 * - `POST /answers` — queues `{ status, body?, headers?, delayMs? }`; once they run out it answers
 *   `200` with `{"ok":true}`.
 */
export async function webhookReceiverDouble(port: number, logger: Logger): Promise<Router> {
  const receiver = await startWebhookReceiver(port);
  const router = Router();
  router.use(json());

  router.get('/', (_request: Request, response: Response) => {
    response.json({ origin: receiver.origin });
  });

  router.get('/calls', (_request: Request, response: Response) => {
    response.json({ calls: receiver.received });
  });

  router.delete('/calls', (_request: Request, response: Response) => {
    receiver.received.splice(0);
    receiver.answers.splice(0);
    response.status(204).end();
  });

  router.post('/answers', (request: Request, response: Response) => {
    const answer = answerOf(request.body);
    if (answer === null) {
      response.status(400).json({ problem: 'answer' });
      return;
    }
    receiver.answers.push(answer);
    logger.debug(
      { op: 'e2e.webhookAnswerQueued', layer: 'adapter', status: answer.status },
      'e2e webhook receiver answer queued',
    );
    response.status(201).json({ queued: receiver.answers.length });
  });

  logger.info(
    { op: 'e2e.webhookReceiver', layer: 'adapter', origin: receiver.origin },
    'e2e webhook receiver listening',
  );
  return router;
}
