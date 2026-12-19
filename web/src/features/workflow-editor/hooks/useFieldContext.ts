import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowIssue, WorkflowSchedule } from '@remote-claude/contracts';

import { useEngines } from '@/features/session';
import type { FieldContext } from '../components/fields/FieldEditor';
import { fieldIssues } from '../lib/field-issues';
import type { WorkflowAgent } from '../lib/workflow-agent';
import { clientOptions } from '../lib/scope-options';
import type { ScopeOption } from '../lib/scope-options';

/** What the fields of one step — or of the top, for `step` null — need of the screen. */
export interface FieldContextSource {
  readonly step: string | null;
  /** The steps that run before it, for `{{ steps.x.output }}`. */
  readonly before: readonly string[];
  /** The inputs the workflow declares, for `{{ inputs.x }}`. */
  readonly inputs: readonly string[];
  /**
   * What the step may read, as the backend said (plan 42, B-09, D-16) — the steps before and the
   * inputs stand in while it has not come, or did not.
   */
  readonly options?: readonly ScopeOption[] | null;
  /** Every step of the workflow, where a fallback may go. */
  readonly steps: readonly string[];
  readonly capabilities: readonly string[];
  /** The engine the step names, if any — the workflow's, then the installation's default, else. */
  readonly engine: string | null;
  /** The agent of the workflow — what its sessions take where they name none. */
  readonly workflow?: WorkflowAgent;
  /**
   * Which fields take the workflow's agent: `all` — a step's —, or `nested` — in the top of the
   * workflow, a responder's, never the workflow's own model and effort.
   */
  readonly inherits?: 'all' | 'nested';
  readonly errors: readonly WorkflowIssue[];
  /** When the active version runs next — the top's, for the `cron` of a `schedule` (plan 37, B-16). */
  readonly schedule?: WorkflowSchedule | null;
  /** Ask the assistant about the field at `path`, named `label`. */
  onAsk?(path: string, label: string): void;
}

/** The engines of the installation, as the agent control lists them. */
function enginesOf(directory: ReturnType<typeof useEngines>['directory']): FieldContext['engines'] {
  return (directory?.engines ?? []).map((engine) => ({ id: engine.id, name: engine.displayName }));
}

/** What the workflow gives the field at [path]: nothing to the top's own fields, when `nested`. */
function inheritedAt(
  inherits: FieldContextSource['inherits'],
  workflow: WorkflowAgent | null,
  path: string,
): WorkflowAgent | null {
  return inherits === 'nested' && !path.includes('.') ? null : workflow;
}

/** What a template offers: the scope of the backend, or — until it comes — the steps and the inputs. */
function completionsOf(source: FieldContextSource): readonly ScopeOption[] {
  return source.options ?? clientOptions(source.before, source.inputs);
}

/** The context of the fields of a form: completions, steps, engines, the validator, the assistant. */
export function useFieldContext(source: FieldContextSource): FieldContext {
  const { t } = useTranslation();
  const engines = useEngines();
  const defaultEngine = engines.directory?.defaultEngine ?? null;
  const workflow = source.workflow ?? null;
  const engine = source.engine ?? workflow?.engine ?? defaultEngine;
  const issues = useMemo(
    () => fieldIssues(source.errors, source.step, (issue) => t(issue.messageKey, issue.params)),
    [source.errors, source.step, t],
  );
  return {
    completions: completionsOf(source),
    steps: source.steps,
    engines: enginesOf(engines.directory),
    capabilities: source.capabilities,
    engineName: engine === null ? null : engines.nameOf(engine),
    defaultEngine,
    agentName: (named) => engines.nameOf(named ?? defaultEngine),
    inheritedAt: (path) => inheritedAt(source.inherits, workflow, path),
    schedule: source.schedule ?? null,
    issuesAt: (path, deep) => [
      ...issues.at(path),
      ...(deep ? issues.under(path).map((each) => each.text) : []),
    ],
    ...(source.onAsk === undefined ? {} : { ask: source.onAsk }),
  };
}
