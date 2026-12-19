import 'reflect-metadata';

import { Test } from '@nestjs/testing';

import { AppModule } from '../../src/app.module';
import { ALL_INTERFACES, configureApp, listen, loadDotEnv } from '../../src/bootstrap';
import { PUSH_SENDER } from '@application/notification';
import { QUERY_FACTORY } from '@adapter/outbound/engines/claude/query.factory';
import { TRANSCRIPT_SDK } from '@adapter/outbound/engines/claude/transcript-sdk';
import { HttpPushSender } from '@adapter/outbound/push/http-push.adapter';
import { PushAccessTokenCache } from '@adapter/outbound/push/push-access-token.cache';
import { PUSH_ACCESS_TOKENS, PUSH_TEXT } from '@adapter/outbound/push/push.tokens';
import { APP_CONFIG } from '@infra/config/environment';
import type { AppConfig } from '@infra/config/environment';
import type { PushTranslator } from '@shared/i18n/push-translator';
import { LOGGER, type Logger } from '@shared/logging/logger';
import { scriptedSdk } from '../fakes/agent-sdk/scripted-query';
import { ScriptedTranscripts } from '../fakes/agent-sdk/scripted-transcripts';
import { withTestEngine } from '../fakes/engine/compose';
import { FailFirstPushSender } from '../fakes/fail-first-push';
import { conversationsElsewhere, ELSEWHERE_PATH } from './conversations-elsewhere';
import { DECISIONS_DOOR_PATH, decisionsDoor } from './decisions-door';
import { DIAGNOSTICS_DOOR_PATH, diagnosticsDoor } from './diagnostics-door';
import { MAIL_DOUBLE_PATH, mailProviderDouble, stackLogin } from './mail-provider-double';
import { PUSH_PROVIDER_PATH, pushProviderDouble } from './push-provider-double';
import { SCHEDULES_DOOR_PATH, schedulesDoor } from './schedules-door';
import { WEBHOOK_RECEIVER_PATH, webhookReceiverDouble } from './webhook-receiver-double';

/** The port a double of the run listens on, from [name] — `null` when the stack gave it none. */
function doublePort(name: string): number | null {
  const value = Number(process.env[name] ?? '');
  return Number.isInteger(value) && value > 0 ? value : null;
}

/**
 * The product, with a scripted Agent SDK behind it.
 *
 * **The same application**: the same module graph, the same gateway, the same four layers, the
 * same PostgreSQL. Two providers are replaced — the function that would spawn the Claude CLI, and
 * the three that read Claude's store of conversations. The first replays a run captured from the
 * real SDK (`pnpm fixtures:record`); the second is a store that starts empty, so an end-to-end run
 * never reads the history of whoever happens to run it.
 *
 * A third is added, not replaced: the test engine of plan 28, B-43, registered beside Claude the
 * same way `withTestEngine` wires it into any suite's `TestingModule` — a `session.start` naming no
 * `engine` still opens on Claude, exactly as every scenario before B-44 already assumed. Only a web
 * e2e spec that asks for `engine: 'test'` ever sees it.
 *
 * The two are **one** Claude, as on a real machine: what the replay says is written to that store,
 * the way `persistSession: true` writes it — so a conversation opened by the suite can be listed,
 * read back after a `gap` and continued (plan 04, F5). And the replay writes the files a recording
 * wrote, in the directory the session runs in, because the undo is about the disk and would
 * otherwise have nothing real to put back.
 *
 * It exists because the end-to-end suite has to be deterministic and Claude is not, and because
 * every run of it would otherwise cost money. The suite that talks to the real thing is
 * `e2e/smoke-live/`, which runs against `main.ts` and is deliberately not a gate.
 *
 * It lives in `test/` rather than behind a flag in `src/`, and that is the whole point: a switch
 * in the product that replaces the Agent SDK is a switch that eventually ships switched on.
 */
async function bootstrap(): Promise<void> {
  loadDotEnv();

  const fixture = process.env['RC_E2E_FIXTURE'] ?? 'tool-turn';
  const transcripts = new ScriptedTranscripts();
  const scripted = scriptedSdk({ fixture, transcripts, performWritesIn: 'cwd' });

  let builder = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(QUERY_FACTORY)
    .useValue(scripted.createQuery)
    .overrideProvider(TRANSCRIPT_SDK)
    .useValue(transcripts);

  // The test engine of plan 28, B-43, registered beside Claude — never instead of it (S-121): every
  // scenario that never names `engine: 'test'` opens on Claude exactly as before (B-44's own
  // regression concern, confirmed by the unmodified rest of this suite staying green).
  builder = withTestEngine()(builder);

  // The real provider, failing its first announcement — only in the real-push run, which sets
  // this (plan 05, S-53). Every other run talks to a provider under `.invalid` anyway.
  if (process.env['RC_E2E_PUSH_FAIL_FIRST'] === '1') {
    builder = builder.overrideProvider(PUSH_SENDER).useFactory({
      inject: [APP_CONFIG, PUSH_ACCESS_TOKENS, PUSH_TEXT, LOGGER],
      factory: (
        config: AppConfig,
        tokens: PushAccessTokenCache,
        text: PushTranslator,
        logger: Logger,
      ) => new FailFirstPushSender(new HttpPushSender(config, tokens, text, logger)),
    });
  }

  const moduleRef = await builder.compile();

  const app = moduleRef.createNestApplication({ bufferLogs: true });
  const port = configureApp(app);
  app.use(ELSEWHERE_PATH, conversationsElsewhere(transcripts));
  // The push provider of the hermetic web run (plan 17, B-26) — reached only when the stack points
  // the push settings at it; every other run keeps its own (`.invalid`, or the real one).
  app.use(PUSH_PROVIDER_PATH, pushProviderDouble());
  // The knobs of plan 18's suite (B-33, B-34): a burst of log, and the health's dependencies made to
  // answer as gone, one at a time — never a container of the stack stopped.
  app.use(DIAGNOSTICS_DOOR_PATH, diagnosticsDoor(app));
  // The opener of plan 31's suite (B-20, B-21, D-35): decisions opened by `OpenDecisionUseCase`, the
  // door the workflow of plan 32 will come in by — no workflow opens one yet.
  app.use(DECISIONS_DOOR_PATH, decisionsDoor(app));
  // The doubles of plan 37's suite (B-18), on the ports the stack chose — only the main backend of a
  // run is given them; the limits backend, over the same database, sends its mail to this one's.
  const logger = app.get<Logger>(LOGGER);
  const mailPort = doublePort('RC_E2E_MAIL_DOUBLE_PORT');
  if (mailPort !== null) {
    app.use(MAIL_DOUBLE_PATH, await mailProviderDouble(mailPort, stackLogin(process.env), logger));
  }
  const receiverPort = doublePort('RC_E2E_WEBHOOK_RECEIVER_PORT');
  if (receiverPort !== null) {
    app.use(WEBHOOK_RECEIVER_PATH, await webhookReceiverDouble(receiverPort, logger));
  }
  // The helper of D-18: a scheduled time written in the past, for the short tick to find (B-18).
  app.use(SCHEDULES_DOOR_PATH, schedulesDoor(app));

  await listen(app, port, ALL_INTERFACES);
}

await bootstrap();
