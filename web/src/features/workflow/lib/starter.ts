/**
 * The text a workflow made by "New workflow" starts from (plan 36, D-50): the format, the [name]
 * the person gave, a manual trigger and one step — the least the format accepts as valid (one step
 * at least), so the editor opens on a drawing, not on errors. [message] is the step's words, in the
 * person's language; both are written as quoted scalars, so no name breaks the text.
 */
export function starterWorkflow(name: string, message: string): string {
  return [
    'format: remote-claude/workflow@1',
    `name: ${JSON.stringify(name)}`,
    'trigger: { on: manual }',
    'steps:',
    '  start:',
    '    action: notify',
    `    message: ${JSON.stringify(message)}`,
    '',
  ].join('\n');
}

/** The longest name the format accepts. */
export const NAME_MAX = 120;
