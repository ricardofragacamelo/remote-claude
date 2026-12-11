import { PermissionRequest, classifyRisk } from '@domain/permission';
import type { PermissionResolution } from '@domain/permission';
import { ASK_A_PERSON } from '@domain/session';
import type { SessionId } from '@domain/session';
import type { Clock } from '@domain/shared';
import type { RequestPermissionCommand } from './commands/request-permission.command';
import type { PermissionBroadcaster } from './ports/permission-broadcaster.port';
import type { PermissionEvents } from './ports/permission-events.port';
import type { PermissionRequestRepository } from './ports/permission-request.repository';
import { requestedPayload } from './permission-payloads';
import type { PermissionAutoAnswer } from './permission-auto-answer';
import type { PermissionDeadlines } from './permission-deadlines';
import type { PermissionRegistry } from './permission-registry';
import type { PermissionSettings } from './permission-settings';
import type { SessionApprovalPolicy } from './session-approval-policy';

/** Either the question is already answered, or it is now on somebody's screen. */
export type PermissionOutcome =
  | { readonly kind: 'settled'; readonly resolution: PermissionResolution }
  | { readonly kind: 'pending'; readonly request: PermissionRequest };

/**
 * The four steps `canUseTool` takes, in the one order that is safe.
 *
 * 1. **idempotency.** The engine redelivers a pending call after a transport gap, and a request id it
 *    has seen before gets the answer it already has — never a second question and never a second
 *    execution;
 * 2. **a rule or Permitir tudo answers without disturbing anybody** ({@link PermissionAutoAnswer}).
 *    Somebody who said "for this session", "in this project" or "always", or who switched the
 *    session to Permitir tudo, is not asked again, and no push goes out. What **is** published is
 *    the resolution, with `auto: true` and a `via`: the person has to be able to see that something
 *    was authorised in their name. The rules and the mode are read on every request, so a revoked
 *    rule or a mode switched off stops answering at once — in a session that is already running, too;
 * 3. **the question is recorded and published**, in that order, so a request nobody can account
 *    for afterwards cannot reach a screen;
 * 4. **the deadline is armed**, and only then is the fact published for whoever is not looking.
 *    It is the only deadline there is.
 *
 * What it does **not** do is wait. Waiting belongs to the session runtime, which is holding the
 * engine's promise — this returns what is known now, and the loop is released by the resolution
 * event ([backend/03](../../../../docs/architecture/backend/03-modules.md#comunicação-assíncrona)).
 */
export class RequestPermissionUseCase {
  constructor(
    private readonly registry: PermissionRegistry,
    private readonly requests: PermissionRequestRepository,
    private readonly autoAnswer: PermissionAutoAnswer,
    private readonly deadlines: PermissionDeadlines,
    private readonly broadcaster: PermissionBroadcaster,
    private readonly events: PermissionEvents,
    private readonly clock: Clock,
    private readonly settings: PermissionSettings,
    // What the session's own policy answers before a question is published (plan 32, B-27) — `null`
    // only in a caller that never wires one.
    private readonly policy: SessionApprovalPolicy | null = null,
  ) {}

  async execute(command: RequestPermissionCommand): Promise<PermissionOutcome> {
    const known = this.registry.find(command.requestId);

    // The **same** question only when it is the same session's. `requestId` is minted by the engine
    // and is expected to be unique, but "expected" is not a guarantee we can afford here: reusing
    // another session's settled answer would silently authorise a tool nobody was asked about.
    // A collision therefore starts a new question rather than inheriting an old verdict.
    if (known !== null && known.sessionId.equals(command.sessionId)) {
      return outcomeOf(known);
    }

    const now = this.clock.now();
    // The questions of an `AskUserQuestion`, normalised once, here — what every screen renders
    // and what an answer is checked against. A question waits longer than a permission (D-07).
    const interaction = command.tool.interaction ?? null;
    const timeoutMs = this.timeoutOf(command, interaction);
    const request = PermissionRequest.open({
      id: command.requestId,
      sessionId: command.sessionId,
      userId: command.userId,
      projectPath: command.projectPath,
      toolUseId: command.toolUseId,
      toolName: command.toolName,
      input: command.input,
      tool: command.tool,
      interaction,
      riskHint: classifyRisk(command.tool),
      requestedAt: now,
      expiresAt: new Date(now.getTime() + timeoutMs),
    });

    this.registry.add(request);
    await this.requests.open(request);

    // The mode as it is **now** — it can change while the session runs, and Permitir tudo switched
    // off has to stop answering at the very next tool.
    if (await this.autoAnswer.tryAnswer(request, command.permissionMode, now)) {
      return outcomeOf(request);
    }

    // After the rules and the mode, before the card (plan 32, B-27): the list the session approved
    // in advance, or the refusal of a session with nobody to ask.
    if (await this.policy?.tryAnswer(request, command.approval ?? ASK_A_PERSON, now)) {
      return outcomeOf(request);
    }

    this.deadlines.arm(request);
    this.broadcaster.request(request.sessionId, {
      type: 'permission.requested',
      payload: requestedPayload(request, this.settings.ruleDefaultLifetimeMs),
    });

    // **After** the card, and that ordering is the whole difference between the two channels:
    // whoever has the screen open has already been asked, and the push exists for whoever has
    // not. Publication never throws, so nothing here can hold the agent loop open.
    this.events.requested({ request });

    return { kind: 'pending', request };
  }

  /**
   * How long a request waits: a question longer than a permission (D-07); a run's session the
   * ceiling of a run — it parks after its `holdFor` (plan 34, S-139).
   */
  private timeoutOf(command: RequestPermissionCommand, interaction: unknown): number {
    const personal =
      interaction === null ? this.settings.timeoutMs : this.settings.questionTimeoutMs;
    return command.startedBy?.kind === 'workflow'
      ? (this.settings.workflowTimeoutMs ?? personal)
      : personal;
  }

  /**
   * The questions of a session that are still open, as payloads.
   *
   * This is what a reconnecting client is owed, and it comes from the registry rather than from
   * the replay buffer: the buffer would hand back every question ever asked, including the ones
   * answered while the client was away. Only the registry knows which are still blocking a loop
   * ([ADR-012](../../../../docs/architecture/shared/00-decisions.md)).
   */
  pendingFor(sessionId: SessionId): readonly Readonly<Record<string, unknown>>[] {
    return this.registry
      .pendingFor(sessionId)
      .map((request) => requestedPayload(request, this.settings.ruleDefaultLifetimeMs));
  }
}

/** A request that is already known, as an outcome. */
function outcomeOf(request: PermissionRequest): PermissionOutcome {
  const resolution = request.resolution;

  return resolution === null ? { kind: 'pending', request } : { kind: 'settled', resolution };
}
