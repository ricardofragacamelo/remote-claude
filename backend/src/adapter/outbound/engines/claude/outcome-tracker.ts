import type {
  ReportedOutcomeStatus,
  ToolOutcomeRecorder,
  ToolOutcomeReport,
} from '@application/session';
import type { CanonicalTool } from '@domain/engine';
import type { SessionId } from '@domain/session';

/** The exit code a failed shell reports, read from the exact prefix of its error — and only there. */
const EXIT_CODE = /^Exit code (\d{1,3})(?:\n|$)/;

/** One invocation that passed the `PreToolUse` hook and has no outcome yet. */
interface OpenInvocation {
  readonly toolName: string;
  readonly tool: CanonicalTool;
  readonly promptId: string | null;
  readonly startedAt: Date;
  /** Waiting on `canUseTool`: it has not been authorised, so an interruption does not end it. */
  asking: boolean;
}

/** What an outcome hook of the CLI carries, as far as this tracker reads it. */
interface OutcomeHookInput {
  readonly tool_use_id?: string;
  readonly duration_ms?: number;
  readonly is_interrupt?: boolean;
  readonly error?: string;
}

/**
 * How Claude reports the outcome of each invocation, turned into the canonical outcome (plan 14, B-08,
 * D-16 — measured in discovery 01 §15).
 *
 * - `PostToolUse` → `succeeded`, with the duration;
 * - `PostToolUseFailure` → `failed`, or `interrupted` when `is_interrupt`, with the duration and the
 *   exit code read from the exact prefix `Exit code N` of the error, whose text is thrown away;
 * - `PermissionDenied`, and the `system/permission_denied` message of the stream — the project's own
 *   deny, which fires no outcome hook — → `refused`;
 * - the session's own interruption → `interrupted` for every invocation already authorised and still
 *   without an outcome: the CLI fires no hook for it, so the runner is the one that knows.
 *
 * A refusal by `canUseTool` gets no outcome at all: the `denied` decision already says it did not run.
 * Nothing here throws, and nothing here waits on the recorder longer than the hook that called it.
 */
export class OutcomeTracker {
  private readonly open = new Map<string, OpenInvocation>();

  constructor(
    private readonly sessionId: SessionId,
    private readonly recorder: ToolOutcomeRecorder,
    private readonly now: () => Date,
  ) {}

  /** An invocation the trail recorded: from here on, an outcome is owed. */
  opened(
    toolUseId: string,
    invocation: Pick<OpenInvocation, 'toolName' | 'tool' | 'promptId'>,
  ): void {
    this.open.set(toolUseId, { ...invocation, startedAt: this.now(), asking: false });
  }

  /** `canUseTool` was asked about it, or answered. */
  asking(toolUseId: string | null, asking: boolean): void {
    const invocation = toolUseId === null ? undefined : this.open.get(toolUseId);
    if (invocation !== undefined) {
      invocation.asking = asking;
    }
  }

  /** `canUseTool` said no: the invocation never runs, and the decision is its whole story. */
  denied(toolUseId: string | null): void {
    if (toolUseId !== null) {
      this.open.delete(toolUseId);
    }
  }

  /** `PostToolUse`. */
  succeeded(input: unknown, fallbackId: string | undefined): Promise<void> {
    const hook = input as OutcomeHookInput;
    return this.report(hook.tool_use_id ?? fallbackId, 'succeeded', durationOf(hook), null);
  }

  /** `PostToolUseFailure`. */
  failed(input: unknown, fallbackId: string | undefined): Promise<void> {
    const hook = input as OutcomeHookInput;
    return this.report(
      hook.tool_use_id ?? fallbackId,
      hook.is_interrupt === true ? 'interrupted' : 'failed',
      durationOf(hook),
      exitCodeOf(hook.error),
    );
  }

  /** `PermissionDenied`, or the `system/permission_denied` message of the stream. */
  refused(toolUseId: string | undefined): Promise<void> {
    return this.report(toolUseId, 'refused', null, null);
  }

  /** The session was interrupted: whatever was running stops, and the CLI says nothing about it. */
  async interrupted(): Promise<void> {
    const at = this.now();
    const running = [...this.open.entries()].filter(([, invocation]) => !invocation.asking);

    for (const [toolUseId, invocation] of running) {
      await this.report(
        toolUseId,
        'interrupted',
        at.getTime() - invocation.startedAt.getTime(),
        null,
      );
    }
  }

  /** The session ended: what never got an outcome reads "did not finish", derived on reading. */
  forget(): void {
    this.open.clear();
  }

  private async report(
    toolUseId: string | undefined,
    status: ReportedOutcomeStatus,
    durationMs: number | null,
    exitCode: number | null,
  ): Promise<void> {
    const invocation = toolUseId === undefined ? undefined : this.open.get(toolUseId);
    if (toolUseId === undefined || invocation === undefined) {
      // An outcome of a call the trail never recorded — refused by the hook itself, or reported
      // twice: there is no invocation to end.
      return;
    }

    this.open.delete(toolUseId);
    const report: ToolOutcomeReport = {
      sessionId: this.sessionId,
      toolUseId,
      toolName: invocation.toolName,
      tool: invocation.tool,
      promptId: invocation.promptId,
      status,
      durationMs,
      exitCode,
      at: this.now(),
    };
    await this.recorder.record(report);
  }
}

/** The duration the CLI measured, or `null` — never zero for "not said" (S-17). */
function durationOf(hook: OutcomeHookInput): number | null {
  return typeof hook.duration_ms === 'number' && Number.isFinite(hook.duration_ms)
    ? Math.max(0, Math.round(hook.duration_ms))
    : null;
}

/** The exit code of the prefix `Exit code N`, or `null` — never a number made up (S-09). */
export function exitCodeOf(error: unknown): number | null {
  if (typeof error !== 'string') {
    return null;
  }

  const match = EXIT_CODE.exec(error);
  return match === null ? null : Number(match[1]);
}
