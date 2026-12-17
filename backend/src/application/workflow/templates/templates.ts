import type { AutonomyProfileName } from '@domain/workflow';

/** The models of the product (plan 34, B-27): how a run of one is asked for. */
export const TEMPLATE_IDS = ['batches', 'untilDone', 'workItem'] as const;

export type TemplateId = (typeof TEMPLATE_IDS)[number];

/** One input of a model's form: its name, its kind, the key of its label (D-28). */
export interface TemplateInput {
  readonly name: string;
  readonly type: 'path' | 'text' | 'list';
  readonly labelKey: string;
  readonly required: boolean;
  readonly defaultValue?: string;
}

/** What a run of a model is started with, besides its inputs — the fields of the form (B-28). */
export interface TemplateParams {
  readonly workspace: string;
  readonly autonomy: AutonomyProfileName;
  /** US$; `null` is no limit — and on an engine that reports no cost (D-29, D-84). */
  readonly budgetUsd: number | null;
  /** A duration; `null` is no limit. */
  readonly timeout: string | null;
  /** The engine; `null`, the installation's. */
  readonly engine: string | null;
  /** Its model and its effort, for every session of the run — `null`, its configured defaults. */
  readonly model: string | null;
  readonly effort: string | null;
  readonly commit: 'perItem' | 'atEnd' | 'never';
}

/** A model of the product: its keys, its form, and the text of a run of it. */
export interface WorkflowTemplate {
  readonly id: TemplateId;
  readonly titleKey: string;
  readonly descriptionKey: string;
  readonly inputs: readonly TemplateInput[];
  /** The `workflow@1` text a run of it with [params] runs — keys where a person reads (D-28). */
  text(params: TemplateParams): string;
}

/** The keys of what a person reads in the models (D-28): the labels of the inputs, the approval. */
export const TEMPLATE_KEYS = {
  spec: 'workflow.template.inputSpec',
  batches: 'workflow.template.inputBatches',
  verify: 'workflow.template.inputVerify',
  size: 'workflow.template.inputSize',
  item: 'workflow.template.inputItem',
  approveTitle: 'workflow.template.workItemApproveTitle',
  approvePrompt: 'workflow.template.workItemApprovePrompt',
} as const;

const SPEC: TemplateInput = {
  name: 'spec',
  type: 'path',
  labelKey: TEMPLATE_KEYS.spec,
  required: true,
};
const VERIFY: TemplateInput = {
  name: 'verify',
  type: 'text',
  labelKey: TEMPLATE_KEYS.verify,
  required: true,
  defaultValue: 'npm test',
};

/** A YAML string, quoted — a folder, an engine. */
const quoted = (value: string) => JSON.stringify(value);

/** The agent of the run — the engine, its model and its effort — each line only when chosen. */
function agentLines(params: TemplateParams): string[] {
  const agent = { engine: params.engine, model: params.model, effort: params.effort };
  return Object.entries(agent).flatMap(([key, value]) =>
    value === null ? [] : [`${key}: ${quoted(value)}`],
  );
}

/** What every model says before its steps: who decides, the limits, git, the notices. */
function head(id: TemplateId, params: TemplateParams, inputs: readonly TemplateInput[]): string {
  const limits = [
    ...(params.timeout === null ? [] : [`timeout: ${params.timeout}`]),
    ...(params.budgetUsd === null ? [] : [`maxCostUsd: ${params.budgetUsd.toFixed(2)}`]),
    'maxSessions: 60',
    // One model runs in several projects at once; the lock of a folder keeps one run in each (D-19).
    'concurrency: parallel',
    'maxParallel: 5',
  ].join(', ');
  const lines = [
    'format: remote-claude/workflow@1',
    `name: workflow.template.${id}Title`,
    `description: workflow.template.${id}Description`,
    'trigger: { on: manual }',
    ...agentLines(params),
    'inputs:',
    ...inputs.map((input) => {
      const fallback =
        input.defaultValue === undefined ? '' : `, default: ${quoted(input.defaultValue)}`;
      return `  ${input.name}: { type: ${input.type}, label: ${input.labelKey}${fallback} }`;
    }),
    `autonomy: ${params.autonomy}`,
    'verify: "{{ inputs.verify }}"',
    `limits: { ${limits} }`,
    `git: { commit: ${params.commit} }`,
    'notifyOn: [itemDone, itemFailed, budget80, runFinished]',
    'steps:',
  ];
  return lines.join('\n');
}

/** A session of a batch, at [indent], with [extra] lines. */
function session(name: string, params: TemplateParams, prompt: string[], extra: string[] = []) {
  return [
    `      ${name}:`,
    '        action: session.start',
    `        workspace: ${quoted(params.workspace)}`,
    '        permissions: rules-then-human',
    '        prompt: |',
    ...prompt.map((line) => `          ${line}`),
    '        output: handoff',
    ...extra.map((line) => `        ${line}`),
  ];
}

/** Verify, fix up to three times, diagnose — the batch of the proposal §9.8, as one block. */
function checked(params: TemplateParams, batch: string): string[] {
  return [
    '      check:',
    '        action: verify',
    `        workspace: ${quoted(params.workspace)}`,
    '        maxVisits: 4',
    '        onError: { goto: fix }',
    '        next: end',
    ...session(
      'fix',
      params,
      [
        `The verification of ${batch} failed:`,
        '<<<',
        // A command that fails printing nothing has an empty summary: still a failure to fix (D-96).
        '{{ steps.check.output.summary | default("(the command printed nothing)") }}',
        '>>>',
        'Fix it without leaving the scope of the batch.',
        '{{ remediation.guidance | default("") }}',
      ],
      ['maxVisits: 3', 'onExhausted: { goto: diagnose }', 'next: check'],
    ),
    '      diagnose: { action: diagnose }',
  ];
}

const PREFLIGHT = [
  '  preflight:',
  '    action: preflight',
  '    checks: [rulesForCommands, workspaceClean, branch, budget, sessionsAvailable]',
];

/** The batches of a `foreach`, from [items]. */
function eachBatch(params: TemplateParams, items: string): string[] {
  return [
    '  each:',
    '    action: foreach',
    `    items: "${items}"`,
    '    as: batch',
    '    onItemFailure: escalate',
    '    steps:',
    ...session('implement', params, [
      'Implement {{ batch }} of {{ inputs.spec }}, and only that.',
      'Decided before starting:',
      '<<<',
      '{{ steps.preflight.output.decisions | bullets }}',
      '>>>',
      'What the batches before left:',
      '<<<',
      '{{ run.handoffs | summaries | bullets }}',
      '>>>',
    ]),
    ...checked(params, '"{{ batch }}"'),
  ];
}

const batches: WorkflowTemplate = {
  id: 'batches',
  titleKey: 'workflow.template.batchesTitle',
  descriptionKey: 'workflow.template.batchesDescription',
  inputs: [
    SPEC,
    { name: 'batches', type: 'list', labelKey: TEMPLATE_KEYS.batches, required: true },
    VERIFY,
  ],
  text(params) {
    return [
      head('batches', params, this.inputs),
      ...PREFLIGHT,
      ...eachBatch(params, '{{ inputs.batches }}'),
      '',
    ].join('\n');
  },
};

const untilDone: WorkflowTemplate = {
  id: 'untilDone',
  titleKey: 'workflow.template.untilDoneTitle',
  descriptionKey: 'workflow.template.untilDoneDescription',
  inputs: [
    SPEC,
    {
      name: 'size',
      type: 'text',
      labelKey: TEMPLATE_KEYS.size,
      required: true,
      defaultValue: '2 phases',
    },
    VERIFY,
  ],
  text(params) {
    return [
      head('untilDone', params, this.inputs),
      ...PREFLIGHT,
      '  loop:',
      '    action: repeat',
      '    maxIterations: 15',
      '    until: { steps.implement.output.remaining: { isEmpty: true } }',
      '    steps:',
      ...session('implement', params, [
        'Read {{ inputs.spec }}. Implement the NEXT pending part, of at most {{ inputs.size }},',
        'and only that. In the note, say in `remaining` what is still left, named as the spec names it.',
        'Already done in this run:',
        '<<<',
        '{{ run.handoffs | summaries | bullets }}',
        '>>>',
      ]),
      ...checked(params, 'this part'),
      '',
    ].join('\n');
  },
};

const workItem: WorkflowTemplate = {
  id: 'workItem',
  titleKey: 'workflow.template.workItemTitle',
  descriptionKey: 'workflow.template.workItemDescription',
  inputs: [{ name: 'item', type: 'text', labelKey: TEMPLATE_KEYS.item, required: true }, VERIFY],
  text(params) {
    return [
      head('workItem', params, this.inputs),
      ...PREFLIGHT,
      '  plan:',
      '    action: session.start',
      `    workspace: ${quoted(params.workspace)}`,
      '    permissions: read-only',
      '    prompt: |',
      '      Break this work item into batches a session can implement one at a time, in order:',
      '      <<<',
      '      {{ inputs.item }}',
      '      >>>',
      '    output:',
      '      schema:',
      '        batches: { type: list, of: text }',
      '  approve:',
      '    action: decision.request',
      `    title: ${TEMPLATE_KEYS.approveTitle}`,
      '    questions:',
      '      - id: batches',
      `        prompt: ${TEMPLATE_KEYS.approvePrompt}`,
      '        kind: list',
      '        items: "{{ steps.plan.output.batches }}"',
      ...eachBatch(params, '{{ steps.approve.output.lists.batches }}').map((line) =>
        line.replace('{{ inputs.spec }}', 'the work item'),
      ),
      '',
    ].join('\n');
  },
};

/** The models of the product, by id — trusted by construction, never activated (B-27). */
export const WORKFLOW_TEMPLATES: ReadonlyMap<TemplateId, WorkflowTemplate> = new Map(
  [batches, untilDone, workItem].map((template) => [template.id, template]),
);
