import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { GUIDE_EXAMPLE, LANGUAGE_GUIDE } from '@application/workflow';
import { graphInstallation, graphTools } from '../../../../support/workflow/graph-tools';

const repository = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../../..');

/** The `workflow@1` schema, as the contracts package ships it. */
function schema(): {
  $defs: Record<string, { properties?: Record<string, { const?: string; enum?: string[] }> }>;
} {
  return JSON.parse(
    readFileSync(
      path.join(repository, 'packages/contracts/schema/formats/workflow.schema.json'),
      'utf8',
    ),
  ) as ReturnType<typeof schema>;
}

/** Every value of `on` the schema accepts. */
function triggers(): string[] {
  const defs = schema().$defs;
  return Object.keys(defs)
    .filter((name) => name.startsWith('trigger') && name !== 'trigger')
    .flatMap((name) => {
      const on = defs[name]?.properties?.['on'];
      return on?.const === undefined ? (on?.enum ?? []) : [on.const];
    });
}

/** Every value of `action` the schema accepts. */
function actions(): string[] {
  return Object.values(schema().$defs)
    .map((def) => def.properties?.['action']?.const)
    .filter((action): action is string => typeof action === 'string');
}

/** Every operator of a condition. */
function operators(): string[] {
  return Object.keys(schema().$defs['operator']?.properties ?? {});
}

describe('the language guide — plan 38, B-04', () => {
  it('names every trigger of the schema — S-08', () => {
    expect(triggers().length).toBeGreaterThan(5);
    for (const trigger of triggers()) {
      expect(LANGUAGE_GUIDE, trigger).toContain(trigger);
    }
  });

  it('names every action of the schema — S-08', () => {
    expect(actions().length).toBeGreaterThan(10);
    for (const action of actions()) {
      expect(LANGUAGE_GUIDE, action).toContain(action);
    }
  });

  it('names every operator of a condition — S-08', () => {
    expect(operators()).toContain('equals');
    for (const operator of operators()) {
      expect(LANGUAGE_GUIDE, operator).toContain(operator);
    }
  });

  it('carries an example the validation of the editor accepts — S-09', async () => {
    const { validator } = graphTools({
      shapes: graphInstallation(['session.start', 'notify', 'decision.request']),
    });

    const result = await validator.check(GUIDE_EXAMPLE, 'u1');

    expect(result.errors).toEqual([]);
    expect(result.valid).toBe(true);
    expect(LANGUAGE_GUIDE).toContain(GUIDE_EXAMPLE);
  });

  it('fits the ceiling of the context — S-10', () => {
    expect(LANGUAGE_GUIDE.length).toBeLessThanOrEqual(12_000);
  });

  it('says what never goes in a workflow, and that saving does not activate — S-11', () => {
    expect(LANGUAGE_GUIDE).toMatch(/never approves a call/);
    expect(LANGUAGE_GUIDE).toMatch(/no mode that\s+skips the rules/);
    expect(LANGUAGE_GUIDE).toMatch(/Saving never activates/);
  });
});
