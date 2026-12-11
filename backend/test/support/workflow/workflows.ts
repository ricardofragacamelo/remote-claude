import YAML from 'yaml';

import type { EngineCapabilities } from '@domain/engine';
import { buildDefinition } from '@domain/workflow';
import type {
  InstallationSnapshot,
  PatternMatcher,
  WorkflowCeilings,
  WorkflowDefinition,
  WorkflowIssue,
} from '@domain/workflow';
import { Re2PatternMatcher } from '@adapter/outbound/workflow/re2-pattern-matcher';
import { ALL_CAPABILITIES } from '../builders/session.builder';

/** The ceilings of a default installation (plan 32, D-22). */
export const CEILINGS: WorkflowCeilings = {
  maxDepth: 5,
  maxRunsPerHour: 60,
  timeoutMs: 48 * 3_600_000,
  maxCostUsd: null,
  maxSessions: 200,
  maxVisits: 10,
  maxParallel: 10,
  maxIterations: 50,
  holdForMs: 600_000,
};

/** The home `~` means in the tests. */
export const HOME = '/home/someone';

/** An engine that can do nothing a workflow cares about: no questions, no plans, no output, no cost. */
export const BARE_CAPABILITIES: EngineCapabilities = {
  ...ALL_CAPABILITIES,
  questions: false,
  planApproval: false,
  structuredOutput: false,
  cost: 'none',
};

/** A workflow of one notice, the smallest valid text, with [lines] put after the head. */
export function workflowText(body: string, head = 'trigger: { on: manual }'): string {
  return `format: remote-claude/workflow@1\nname: Test\n${head}\n${body}`;
}

/** The structure a YAML text says. */
export function rawOf(text: string): Readonly<Record<string, unknown>> {
  return YAML.parse(text) as Readonly<Record<string, unknown>>;
}

/** The definition of a text, and the problems reading it found. */
export function definitionOf(
  text: string,
  ceilings: WorkflowCeilings = CEILINGS,
): { readonly definition: WorkflowDefinition; readonly issues: readonly WorkflowIssue[] } {
  return buildDefinition(rawOf(text), { home: HOME, ceilings });
}

/** An installation with Claude-like `claude` and a bare `bare` engine; every folder allowed unless said. */
export function snapshot(overrides: Partial<InstallationSnapshot> = {}): InstallationSnapshot {
  const matcher: PatternMatcher = new Re2PatternMatcher();
  return {
    engines: new Map([
      ['claude', ALL_CAPABILITIES],
      ['bare', BARE_CAPABILITIES],
    ]),
    defaultEngine: 'claude',
    ceilings: CEILINGS,
    workspaces: new Map(),
    matcher,
    ...overrides,
  };
}

/** The keys of [issues], in order — what most assertions compare. */
export function keysOf(issues: readonly WorkflowIssue[]): string[] {
  return issues.map((issue) => issue.messageKey);
}
