import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { STARTER_SESSION, startedActions, starterOf } from '@application/workflow';
import { graphInstallation, graphTools } from '../../../support/workflow/graph-tools';

const repository = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../..');

/** Every value of `action` the format accepts. */
function formatActions(): string[] {
  const schema = JSON.parse(
    readFileSync(
      path.join(repository, 'packages/contracts/schema/formats/workflow.schema.json'),
      'utf8',
    ),
  ) as { $defs: Record<string, { properties?: Record<string, { const?: string }> }> };
  return Object.values(schema.$defs)
    .map((def) => def.properties?.['action']?.const)
    .filter((action): action is string => typeof action === 'string');
}

/** The answers of a question or a plan exist only under the trigger they answer (plan 35). */
const TRIGGERS: Readonly<Record<string, string>> = {
  'question.answer': 'session.questionAsked',
  'plan.decide': 'session.planProposed',
};

/** A workflow whose step `probe` is born from the starter of [action], after a session to name. */
function withStarter(action: string): string {
  const body = (starterOf(action) ?? '')
    .split('\n')
    .filter((line) => line !== '{}')
    .map((line) => `    ${line}`);
  return [
    'format: remote-claude/workflow@1',
    'name: Starter',
    `trigger: { on: ${TRIGGERS[action] ?? 'manual'} }`,
    'steps:',
    `  ${STARTER_SESSION}:`,
    '    action: session.start',
    '    workspace: .',
    '    prompt: "Open it."',
    '    permissions: ask-human',
    '  probe:',
    `    action: ${action}`,
    ...body,
    '',
  ].join('\n');
}

describe('the starters of the actions — plan 39, B-06', () => {
  it('passes the whole validation for every action — S-27', async () => {
    const shapes = graphInstallation(formatActions());
    const { validator } = graphTools({
      shapes: {
        ...shapes,
        availability: () => ({
          ...shapes.availability(),
          triggers: new Set(['manual', ...Object.values(TRIGGERS)]),
        }),
      },
    });

    for (const action of formatActions()) {
      const result = await validator.check(withStarter(action), 'u1');

      expect(result.errors, action).toEqual([]);
    }
  });

  it('has one for every action of the format — S-28', () => {
    expect(formatActions().length).toBeGreaterThan(10);
    for (const action of formatActions()) {
      expect(startedActions(), action).toContain(action);
    }
  });

  it('has none for an action the format does not have — S-28', () => {
    expect(starterOf('nothing.here')).toBeNull();
  });
});
