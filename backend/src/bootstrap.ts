import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { WsAdapter } from '@nestjs/platform-ws';
import cookieParser from 'cookie-parser';
import { json } from 'express';
import { ShutdownSignal } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';

import { MAX_IMPORT_BYTES } from '@application/permission';
import { WORKFLOW_TEXT_MAX } from '@adapter/inbound/http/workflow/workflow.dto';
import { APP_CONFIG, type AppConfig } from '@infra/config/environment';
import { ENGINE_ENVIRONMENT_FIXUPS } from '@infra/modules/engines';
import { LOGGER, type Logger } from '@shared/logging/logger';
import { NestLoggerBridge } from '@shared/logging/nest-logger';

/** The repository's own `.env`, from this file's location. */
export function repositoryDotEnv(): string {
  return path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '.env');
}

/**
 * Loads the repository `.env` when the process was not started by `pnpm dev`.
 *
 * The startup script already exports it; running `pnpm --filter backend dev` on its own does not,
 * and a backend that refuses to start because nobody sourced a file is friction with no upside.
 *
 * @param file the file to load; a parameter so a test can point it somewhere it owns rather than
 *   at whatever the machine happens to have
 * @returns whether there was one to load
 */
export function loadDotEnv(file: string = repositoryDotEnv()): boolean {
  const loaded = fs.existsSync(file);

  if (loaded) {
    process.loadEnvFile(file);
  }

  for (const fixup of ENGINE_ENVIRONMENT_FIXUPS) {
    fixup(process.env);
  }
  return loaded;
}

/**
 * The signals that shut the application down: every one Nest knows, **except** `SIGHUP`.
 *
 * `SIGHUP` reloads the workspace allowlist (06 · D-15). Left in this list, Nest's hook would close
 * the application on it and then re-raise it — the operator adding a folder would take the backend,
 * its sockets and every live session down with it (plan 06, S-180).
 */
export const SHUTDOWN_SIGNALS: readonly ShutdownSignal[] = Object.values(ShutdownSignal).filter(
  (signal) => signal !== ShutdownSignal.SIGHUP,
);

/**
 * Everything a built application needs before it listens.
 *
 * Written once because there is more than one way into this process: `main.ts` is the product, and
 * the end-to-end suite starts the same application with a scripted engine behind it. Two copies
 * of this block would be two places for the CORS origin or the WebSocket adapter to differ — and
 * a suite running against an application configured differently from the product proves nothing
 * about the product.
 *
 * @returns the port it was configured to listen on
 */
export function configureApp(app: INestApplication): number {
  const config = app.get<AppConfig>(APP_CONFIG);
  const logger = app.get<Logger>(LOGGER);

  app.useLogger(new NestLoggerBridge(logger));
  app.useWebSocketAdapter(new WsAdapter(app));
  app.use(cookieParser());
  // Before Nest's own parser, which then finds the body read and leaves it: a file's contents need
  // a ceiling of their own, and raising the global one would raise it for every route
  // (plan 07, D-04). Wrapped under a name of its own: Nest skips registering its parser when a
  // middleware called `jsonParser` is already on the stack, and every other route would lose its
  // body.
  const filesJson = json({ limit: config.files.requestBodyBytes });
  app.use(
    '/files',
    function filesBodyParser(request: unknown, response: unknown, next: () => void) {
      filesJson(request as never, response as never, next);
    },
  );
  // Same trick, for the one other body this big: an import file is JSON inside JSON, so its own
  // 256 KB ceiling (plan 15, D-17) needs room for the escaping — the exact ceiling is the use
  // case's own to enforce, with the right error; this only keeps the body from being cut first.
  const importJson = json({ limit: MAX_IMPORT_BYTES * 2 });
  app.use(
    '/permission-rules/import',
    function permissionRuleImportBodyParser(request: unknown, response: unknown, next: () => void) {
      importJson(request as never, response as never, next);
    },
  );
  // A workflow's text is up to 256 KiB (plan 32, D-30), JSON-escaped in its body.
  const workflowJson = json({ limit: WORKFLOW_TEXT_MAX * 2 });
  app.use(
    '/workflows',
    function workflowBodyParser(request: unknown, response: unknown, next: () => void) {
      workflowJson(request as never, response as never, next);
    },
  );
  app.enableCors({ origin: config.webOrigin, credentials: true });
  app.enableShutdownHooks([...SHUTDOWN_SIGNALS]);

  return config.port;
}

/** What the product binds to. Every interface, because it is reached from another device. */
export const ALL_INTERFACES = '0.0.0.0';

/**
 * Starts listening, and says so on the one line an operator greps for.
 *
 * `host` has no default on purpose. The product binds everything, because the phone that approves
 * a permission is not on this machine; a suite binds the loopback, so two runs on one box cannot
 * reach each other's application. A default would make one of the two the silent case, and the
 * silent case is the one nobody checks.
 */
export async function listen(app: INestApplication, port: number, host: string): Promise<void> {
  await app.listen(port, host);

  app
    .get<Logger>(LOGGER)
    .info({ op: 'server.start', layer: 'infrastructure', port }, 'backend listening');
}
