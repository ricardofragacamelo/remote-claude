import type { GraphNodeKind } from '@domain/workflow';
import { starterOf } from './action-starters';
import type { ActionShape, FieldShape, WorkflowSchema } from './ports/workflow-schema.port';
import type { WorkflowInstallation } from './ports/workflow-installation.port';

/** One field of an action, as the editor's form draws it (plan 36, B-07). */
export interface CatalogField extends FieldShape {
  /** The capability of an engine the field needs (`structuredOutput`), never an engine's name. */
  readonly capability: string | null;
  readonly labelKey: string;
  readonly helpKey: string;
}

/** One action of the format, as the palette and the form offer it (plan 36, B-07; D-06). */
export interface CatalogAction {
  readonly action: string;
  readonly node: GraphNodeKind;
  readonly container: boolean;
  readonly available: boolean;
  readonly plan: number | null;
  readonly capability: string | null;
  readonly labelKey: string;
  readonly helpKey: string;
  readonly fields: readonly CatalogField[];
  /** The body a new step of it is born with — empty when the table does not have it (plan 39, D-07). */
  readonly starter: string;
}

/**
 * What each action draws (plan 36, B-05). An action the table does not name is a plain step: a new
 * action of the format shows up, drawn, without a change here (S-28). A container is a group by its
 * shape — it holds `steps` —, whatever its name.
 */
const NODE_KINDS: Readonly<Record<string, GraphNodeKind>> = {
  'session.start': 'session',
  'session.prompt': 'session',
  'session.interrupt': 'session',
  'session.close': 'session',
  'decision.request': 'human',
  notify: 'notify',
  'email.send': 'notify',
  'webhook.call': 'notify',
  wait: 'wait',
  'workflow.run': 'run',
  preflight: 'check',
  verify: 'check',
  diagnose: 'check',
  'question.answer': 'answer',
  'plan.decide': 'answer',
};

/** The capability an action needs of the engine of the session it answers for (12-engines). */
const ACTION_CAPABILITIES: Readonly<Record<string, string>> = {
  'question.answer': 'questions',
  'plan.decide': 'planApproval',
};

/** The capability a field needs of the engine of its session — the structured output (S-75). */
const FIELD_CAPABILITIES: Readonly<Record<string, string>> = {
  output: 'structuredOutput',
};

/** The name of an action as one segment of a key: `session.start` → `sessionStart`. */
export function actionKey(action: string): string {
  return action.replace(/\.([a-z])/g, (_, letter: string) => letter.toUpperCase());
}

/**
 * The actions of `workflow@1` for the editor (plan 36, B-07; D-06): derived from the JSON Schema of
 * the format — the single source of the form, the palette and the help —, with what each draws,
 * whether it holds steps, whether this installation runs it, and the keys of its label and help.
 */
export class WorkflowActionCatalogue {
  private cached: readonly CatalogAction[] | null = null;
  private cachedTop: readonly CatalogField[] | null = null;

  constructor(
    private readonly schema: WorkflowSchema,
    private readonly installation: WorkflowInstallation,
  ) {}

  list(): readonly CatalogAction[] {
    this.cached ??= this.schema.actions().map((shape) => this.entry(shape));
    return this.cached;
  }

  /** The fields of the top of a text, as the mode Configuration draws them (plan 40, B-14). */
  top(): readonly CatalogField[] {
    this.cachedTop ??= this.schema.topFields().map((field) => this.field(field));
    return this.cachedTop;
  }

  /** What [action] draws — a group when it holds steps, a plain step when the table does not know it. */
  kindOf(action: string): GraphNodeKind {
    const shape = this.list().find((entry) => entry.action === action);
    if (shape?.container === true) {
      return 'group';
    }
    return NODE_KINDS[action] ?? 'step';
  }

  /** The ceiling of a field: the installation's for the visits and the iterations (S-74), else the format's. */
  private ceilingOf(field: FieldShape): number | null {
    const { ceilings } = this.installation;
    if (field.name === 'maxVisits') {
      return ceilings.maxVisits;
    }
    return field.name === 'maxIterations' ? ceilings.maxIterations : field.max;
  }

  private entry(shape: ActionShape): CatalogAction {
    const key = actionKey(shape.action);
    const available = this.installation.availability().actions.has(shape.action);
    return {
      action: shape.action,
      node: shape.container ? 'group' : (NODE_KINDS[shape.action] ?? 'step'),
      container: shape.container,
      available,
      plan: available ? null : shape.plan,
      capability: ACTION_CAPABILITIES[shape.action] ?? null,
      labelKey: `workflowAction.${key}.label`,
      helpKey: `workflowAction.${key}.help`,
      starter: starterOf(shape.action) ?? '',
      fields: shape.fields.map((field) => this.field(field)),
    };
  }

  private field(field: FieldShape): CatalogField {
    return {
      ...field,
      max: this.ceilingOf(field),
      capability: FIELD_CAPABILITIES[field.name] ?? null,
      labelKey: `workflowField.${field.name}.label`,
      helpKey: `workflowField.${field.name}.help`,
    };
  }
}
