import { json, Router, urlencoded } from 'express';
import type { Request, Response } from 'express';

/** Where the push provider of the hermetic web run answers — on the scripted entry point only. */
export const PUSH_PROVIDER_PATH = '/e2e/push-provider';

/** The access token the double grants. It is checked on every send, as a provider would. */
const ACCESS_TOKEN = 'e2e-push-access-token';

/** How long the granted token lives — longer than any run, so the exchange happens once. */
const TOKEN_LIFETIME_SECONDS = 3_600;

/** One message as the provider received it: whether it came authorised, and its body, whole. */
interface ReceivedMessage {
  readonly at: string;
  readonly authorised: boolean;
  readonly body: unknown;
}

/**
 * The push provider of the hermetic web run (plan 17, B-26): the far side of `HttpPushSender`,
 * standing where the real provider stands — the stack points `RC_PUSH_ENDPOINT` and the credential's
 * `token_uri` here (`pushProviderDouble` in `scripts/lib/stack.mjs`). Nothing of the product is
 * replaced: the credential is read, the assertion signed and exchanged, the body built and posted by
 * the product's own code; only the server that takes it is this one.
 *
 * - `POST /token` grants an access token for a signed assertion — `200`, or `400` without one.
 * - `POST /send` takes a message — `200` when it carries the granted token, `401` otherwise — and
 *   keeps it, whole, as it arrived.
 * - `GET /messages` answers what it kept, oldest first — what the suite reads to prove what crossed.
 *
 * It keeps everything for the life of the process: a run is short, and a spec that needs its own
 * messages tells them apart by the push token it registered.
 */
export function pushProviderDouble(): Router {
  const router = Router();
  const received: ReceivedMessage[] = [];

  router.use(json());
  router.use(urlencoded({ extended: false }));

  router.post('/token', (request: Request, response: Response) => {
    const form = request.body as { grant_type?: unknown; assertion?: unknown };

    if (typeof form.assertion !== 'string' || form.assertion === '') {
      response.status(400).json({ error: 'invalid_grant' });
      return;
    }

    response.json({ access_token: ACCESS_TOKEN, expires_in: TOKEN_LIFETIME_SECONDS });
  });

  router.post('/send', (request: Request, response: Response) => {
    const authorised = request.headers.authorization === `Bearer ${ACCESS_TOKEN}`;
    received.push({ at: new Date().toISOString(), authorised, body: request.body as unknown });

    if (!authorised) {
      response.status(401).json({ error: 'unauthenticated' });
      return;
    }

    response.json({ name: `e2e-message-${String(received.length)}` });
  });

  router.get('/messages', (_request: Request, response: Response) => {
    response.json({ messages: received });
  });

  return router;
}
