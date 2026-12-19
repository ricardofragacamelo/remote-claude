import fs from 'node:fs';

import { json, Router } from 'express';
import type { Request, Response } from 'express';

import type { Logger } from '@shared/logging/logger';
import { SMTP_MODES, startSmtpDouble } from '../support/mail/smtp-double';
import type { SmtpLogin, SmtpMode } from '../support/mail/smtp-double';

/** Where the suite reads and steers the SMTP double — on the scripted entry point only. */
export const MAIL_DOUBLE_PATH = '/e2e/mail-double';

/**
 * The login the stack configured the sender with (`mailProviderDouble` in `scripts/lib/stack.mjs`):
 * the user, and the password read from the very file the backend reads it from — so a mail the double
 * takes proves the sender read the file and logged in with it. `null` without both.
 */
export function stackLogin(env: NodeJS.ProcessEnv): SmtpLogin | null {
  const user = env['RC_MAIL_SMTP_USER'];
  const file = env['RC_MAIL_SMTP_PASSWORD_FILE'];
  if (user === undefined || user === '' || file === undefined || file === '') {
    return null;
  }
  return { user, password: fs.readFileSync(file, 'utf8').replace(/\r?\n$/, '') };
}

function isMode(value: unknown): value is SmtpMode {
  return SMTP_MODES.includes(value as SmtpMode);
}

/**
 * The mail server of the hermetic run (plan 37, B-18): an SMTP server in the scripted backend's own
 * process, on the port the stack chose (`RC_E2E_MAIL_DOUBLE_PORT`), standing where the installation's
 * server stands — the stack points `RC_MAIL_*` here by `--set`. Nothing of the product is replaced:
 * the mail is built, rendered, sanitised and handed over SMTP by the product's own code.
 *
 * - `GET /messages` — every mail it took, oldest first, each `{ at, from, to, raw }`;
 * - `DELETE /messages` — forgets them, and goes back to taking mail (`accept`);
 * - `PUT /mode` — `{ mode }`: `accept`, `refuse` (`550` to every mail) or `silent` (never greets).
 *
 * Both suites reach it: the browser's specs directly, the app through the web of the stack (`/api`).
 */
export async function mailProviderDouble(
  port: number,
  login: SmtpLogin | null,
  logger: Logger,
): Promise<Router> {
  const double = await startSmtpDouble(login === null ? { port } : { port, login });
  const router = Router();
  router.use(json());

  router.get('/messages', (_request: Request, response: Response) => {
    response.json({ messages: double.received });
  });

  router.delete('/messages', (_request: Request, response: Response) => {
    double.received.splice(0);
    double.answers.splice(0);
    double.mode = 'accept';
    response.status(204).end();
  });

  router.put('/mode', (request: Request, response: Response) => {
    const { mode } = request.body as { mode?: unknown };
    if (!isMode(mode)) {
      response.status(400).json({ problem: 'mode', accepted: SMTP_MODES });
      return;
    }
    double.mode = mode;
    logger.debug({ op: 'e2e.mailDoubleMode', layer: 'adapter', mode }, 'e2e mail double mode set');
    response.json({ mode });
  });

  logger.info(
    { op: 'e2e.mailDouble', layer: 'adapter', port: double.port, login: login !== null },
    'e2e mail double listening',
  );
  return router;
}
