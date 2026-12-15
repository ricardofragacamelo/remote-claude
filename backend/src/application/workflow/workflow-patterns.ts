/**
 * The ready-made patterns of the palette (plan 40, B-05; D-02): several steps that already work
 * together, as the YAML of a `steps` map whose names point at one another. The editor renames them
 * when it inserts one, as it does a paste; the test of the patterns inserts each into a workflow and
 * passes it through the whole validation (S-20). The keys of the title and the description are the
 * client's to translate.
 */
export interface WorkflowPattern {
  readonly id: string;
  /** The category of step it is shown under — one of the palette's (plan 39, D-09). */
  readonly category: 'agent' | 'human' | 'control' | 'notify';
  readonly titleKey: string;
  readonly descriptionKey: string;
  readonly yaml: string;
}

function pattern(
  id: string,
  category: WorkflowPattern['category'],
  lines: string[],
): WorkflowPattern {
  return {
    id,
    category,
    titleKey: `workflowPattern.${id}.title`,
    descriptionKey: `workflowPattern.${id}.description`,
    yaml: lines.join('\n'),
  };
}

const PATTERNS: readonly WorkflowPattern[] = [
  pattern('verifyUntilGreen', 'agent', [
    'work:',
    '  action: session.start',
    '  workspace: .',
    '  prompt: "Implement the task."',
    '  permissions: ask-human',
    'until-green:',
    '  action: repeat',
    '  until: { steps.check.status: { equals: completed } }',
    '  maxIterations: 5',
    '  steps:',
    '    check:',
    '      action: verify',
    '      command: "npm test"',
    '      onError: continue',
    '    fix:',
    '      action: session.prompt',
    '      session: work',
    '      prompt: "The checks failed. Fix what they report."',
    'close:',
    '  action: session.close',
    '  session: work',
  ]),
  pattern('decideEachBatch', 'human', [
    'each-batch:',
    '  action: foreach',
    '  items: [first, second]',
    '  steps:',
    '    decide:',
    '      action: decision.request',
    '      title: "Decide on {{ item }}"',
    '      questions:',
    '        - id: choice',
    '          kind: confirm',
    '          prompt: "Go on with {{ item }}?"',
  ]),
  pattern('decideAndTell', 'human', [
    'decide:',
    '  action: decision.request',
    '  title: "Decide how to go on"',
    '  questions:',
    '    - id: choice',
    '      kind: confirm',
    '      prompt: "Go on?"',
    'tell:',
    '  action: notify',
    '  message: "The decision was taken."',
  ]),
  pattern('retryWithCeiling', 'control', [
    'retry:',
    '  action: repeat',
    '  until: { steps.attempt.status: { equals: completed } }',
    '  maxIterations: 3',
    '  steps:',
    '    attempt:',
    '      action: verify',
    '      command: "npm test"',
    '      onError: continue',
    '    pause:',
    '      action: wait',
    '      for: 1m',
  ]),
];

/** The catalogue of patterns — the same for every user, as the catalogue of actions is. */
export class WorkflowPatternCatalogue {
  list(): readonly WorkflowPattern[] {
    return PATTERNS;
  }
}
