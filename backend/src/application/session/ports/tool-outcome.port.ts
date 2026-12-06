import type { CanonicalTool } from '@domain/engine';
import type { SessionId } from '@domain/session';

/** How an invocation ended, as an engine's adapter says it — the canonical outcome (plan 14, D-01). */
export type ReportedOutcomeStatus = 'succeeded' | 'failed' | 'interrupted' | 'refused';

/**
 * One invocation's outcome, as the core receives it from an engine's adapter.
 *
 * The adapter has already read whatever the engine reports — a hook, a message of the stream, its
 * own interruption — and the core never sees any of it: the status, how long the tool ran and the exit
 * code, each `null` when the engine did not say. Never the output of the tool.
 */
export interface ToolOutcomeReport {
  readonly sessionId: SessionId;
  readonly toolUseId: string;
  readonly toolName: string;
  readonly tool: CanonicalTool;
  readonly promptId: string | null;
  readonly status: ReportedOutcomeStatus;
  readonly durationMs: number | null;
  readonly exitCode: number | null;
  readonly at: Date;
}

/**
 * Who is told how each invocation ended (plan 14, B-08).
 *
 * The opposite of {@link import('./tool-invocation.port').ToolInvocationRecorder} in the one thing
 * that matters: it **never refuses** and never rejects — the tool already ran. What protects the
 * authorisation is the intention recorded before; the outcome is an account of what happened.
 */
export interface ToolOutcomeRecorder {
  record(report: ToolOutcomeReport): Promise<void>;
}

export const TOOL_OUTCOME_RECORDER = Symbol('ToolOutcomeRecorder');
