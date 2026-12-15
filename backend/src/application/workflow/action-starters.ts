/**
 * The body a new step of each action is born with (plan 39, B-06; D-07): the smallest YAML that
 * passes the validation, its required fields filled with examples — what the palette inserts, and
 * where the certain correction of a missing field takes its value from (D-18). Without `action`.
 *
 * A field that names another step (`session`) names {@link STARTER_SESSION}: the editor writes the
 * session step before the new one in its place. An action the table does not have is born with no
 * body — the test of the starters fails first (S-28).
 */
export const STARTER_SESSION = 'work';

const STARTERS: Readonly<Record<string, string>> = {
  'session.start': [
    'workspace: .',
    'prompt: "Describe the task for the agent."',
    'permissions: ask-human',
  ].join('\n'),
  'session.prompt': [`session: ${STARTER_SESSION}`, 'prompt: "What to do next."'].join('\n'),
  'session.interrupt': `session: ${STARTER_SESSION}`,
  'session.close': `session: ${STARTER_SESSION}`,
  notify: 'message: "Something to tell."',
  'decision.request': [
    'title: "Decide how to go on"',
    'questions:',
    '  - id: choice',
    '    kind: confirm',
    '    prompt: "Go on?"',
  ].join('\n'),
  wait: 'for: 10m',
  'workflow.run': 'workflow: other-workflow',
  preflight: '{}',
  foreach: [
    'items: [first, second]',
    'steps:',
    '  each:',
    '    action: notify',
    '    message: "{{ item }}"',
  ].join('\n'),
  repeat: [
    'until: { steps.again.status: { equals: completed } }',
    'steps:',
    '  again:',
    '    action: notify',
    '    message: "Once more."',
  ].join('\n'),
  verify: 'command: "npm test"',
  diagnose: '{}',
  'question.answer': ['answers:', '  choice: "yes"'].join('\n'),
  'plan.decide': 'decision: approve',
  'email.send': ['subject: "Subject"', 'body: "What to say."'].join('\n'),
  'webhook.call': 'url: https://example.com/hook',
};

/** The starter of [action], or `null` when the table does not have it. */
export function starterOf(action: string): string | null {
  return STARTERS[action] ?? null;
}

/** Every action with a starter — what the test of the starters walks. */
export function startedActions(): readonly string[] {
  return Object.keys(STARTERS);
}
