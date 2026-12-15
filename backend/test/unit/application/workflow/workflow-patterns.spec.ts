import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import { WorkflowPatternCatalogue } from '@application/workflow';
import type { WorkflowPattern } from '@application/workflow';
import { graphInstallation, graphTools } from '../../../support/workflow/graph-tools';

const ACTIONS = [
  'session.start',
  'session.prompt',
  'session.close',
  'notify',
  'wait',
  'decision.request',
  'foreach',
  'repeat',
  'verify',
];

const patterns = new WorkflowPatternCatalogue().list();

/** Every step name a fragment declares, the ones inside its groups included. */
function namesOf(steps: Record<string, unknown>): string[] {
  return Object.entries(steps).flatMap(([name, body]) => {
    const inner = (body as { steps?: Record<string, unknown> }).steps;
    return [name, ...(inner === undefined ? [] : namesOf(inner))];
  });
}

/** The names a fragment points at: a session, a `goto`, a `steps.<name>` of a condition. */
function referencesOf(yaml: string): string[] {
  const sessions = [...yaml.matchAll(/session: ([a-z][a-z0-9-]*)/g)].map((match) => match[1]);
  const steps = [...yaml.matchAll(/steps\.([a-z][a-z0-9-]*)\./g)].map((match) => match[1]);
  const gotos = [...yaml.matchAll(/goto: ([a-z][a-z0-9-]*)/g)].map((match) => match[1]);
  return [...sessions, ...steps, ...gotos].filter((name): name is string => name !== undefined);
}

/** [pattern] with every name it declares renamed with `-2`, as the editor does on a collision. */
function renamed(pattern: WorkflowPattern): string {
  const names = namesOf(parse(pattern.yaml) as Record<string, unknown>);
  let yaml = pattern.yaml;
  for (const name of names) {
    yaml = yaml
      .replace(new RegExp(`^(\\s*)${name}:$`, 'gm'), `$1${name}-2:`)
      .replace(new RegExp(`session: ${name}$`, 'gm'), `session: ${name}-2`)
      .replace(new RegExp(`steps\\.${name}\\.`, 'g'), `steps.${name}-2.`);
  }
  return yaml;
}

/** A workflow with a step before [yaml], indented under `steps`. */
function inserted(yaml: string): string {
  return [
    'format: remote-claude/workflow@1',
    'name: Patterns',
    'trigger: { on: manual }',
    'steps:',
    '  start: { action: notify, message: "Start." }',
    ...yaml.split('\n').map((line) => `  ${line}`),
    '',
  ].join('\n');
}

describe('the ready-made patterns of the palette — plan 40, B-05, D-02', () => {
  it('has the four of the decision, each with the keys of its title and description', () => {
    expect(patterns.map((pattern) => pattern.id)).toEqual([
      'verifyUntilGreen',
      'decideEachBatch',
      'decideAndTell',
      'retryWithCeiling',
    ]);
    for (const pattern of patterns) {
      expect(pattern.titleKey).toBe(`workflowPattern.${pattern.id}.title`);
      expect(pattern.descriptionKey).toBe(`workflowPattern.${pattern.id}.description`);
    }
  });

  it('passes the whole validation, inserted into a workflow and renamed — S-20', async () => {
    const { validator } = graphTools({ shapes: graphInstallation(ACTIONS) });

    for (const pattern of patterns) {
      for (const yaml of [pattern.yaml, renamed(pattern)]) {
        const result = await validator.check(inserted(yaml), 'u1');
        expect(result.errors, `${pattern.id}\n${yaml}`).toEqual([]);
      }
    }
  });

  it('points only at names of its own — S-21', () => {
    for (const pattern of patterns) {
      const names = namesOf(parse(pattern.yaml) as Record<string, unknown>);
      for (const reference of referencesOf(pattern.yaml)) {
        expect(names, `${pattern.id} → ${reference}`).toContain(reference);
      }
    }
  });
});
