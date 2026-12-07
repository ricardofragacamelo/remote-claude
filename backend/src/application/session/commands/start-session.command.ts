import type { UserId } from '@domain/auth';
import type {
  EffortLevel,
  PermissionMode,
  SessionApproval,
  SessionClient,
  SessionStarter,
} from '@domain/session';

/**
 * Input of `StartSessionUseCase`.
 *
 * Every optional choice is `null` rather than absent: with `exactOptionalPropertyTypes` an omitted
 * property and an explicit `undefined` are different types, and "use the installation's default"
 * deserves to be a value the caller states rather than a field they forgot.
 */
export interface StartSessionCommand {
  readonly workspacePath: string;
  readonly model: string | null;
  readonly permissionMode: PermissionMode | null;

  /**
   * The engine to open on, or `null` for the installation's default (ADR-025). A resume opens on
   * the engine of the conversation it continues, and this is ignored.
   */
  readonly engine?: string | null;

  /**
   * The conversation to continue, `{ engine, id }`, or `null` for a fresh one. Checked by the
   * engine's own rule before anything is spawned.
   */
  readonly resumeFrom: { readonly engine: string; readonly id: string } | null;

  /**
   * The prompt of `resumeSessionId` to send again, edited: the conversation forks from **before** it,
   * always under a new id (plan 08, D-19) — or `null` (or absent, as before plan 08) for a plain
   * resume.
   */
  readonly forkAt?: string | null;

  /** How hard the model thinks — chosen in the draft, for the life of the session (D-16). */
  readonly effort?: EffortLevel | null;

  readonly userId: UserId;

  /** The client that asked: a browser, or the app — said in the list of live sessions. */
  readonly openedFrom: SessionClient;

  /**
   * The JSON Schema every turn's output is given back against — a step of a workflow that asked for
   * structured output (plan 32, D-25); absent or `null` for any other session.
   */
  readonly outputSchema?: Readonly<Record<string, unknown>> | null;

  /**
   * What the session approves in advance — who answers what no rule does, and the calls approved
   * without asking (plan 32, B-27). Nothing, and a person to ask, when absent.
   */
  readonly approval?: SessionApproval;

  /** Who opens it — a run of a workflow, through its bridge (plan 32, B-16); a person when absent. */
  readonly startedBy?: SessionStarter;
}
