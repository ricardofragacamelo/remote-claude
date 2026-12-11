import { describe, expect, it } from 'vitest';

import {
  CHECK_SCRIPT,
  WORKFLOW_OUTPUT_SCHEMAS,
  WORKFLOW_SCENARIOS,
} from '../../../scripts/lib/workflow-recordings.mjs';

/** @param {string} name */
const scenario = (name) => {
  const found = WORKFLOW_SCENARIOS.find((each) => each.name === name);
  if (found === undefined) {
    throw new Error(name);
  }
  return found;
};

/**
 * The schema [name] asks the agent for.
 *
 * @param {string} name
 * @returns {unknown}
 */
const schemaOf = (name) =>
  /** @type {{ outputFormat?: { schema?: unknown } } | undefined} */ (scenario(name).options)
    ?.outputFormat?.schema;

/** @param {unknown} output */
const ended = (output) => [{ type: 'assistant' }, { type: 'result', structured_output: output }];

describe('the recordings of the chained work — plan 34, B-37', () => {
  it('asks each session for the schema the backend sends', () => {
    expect(scenario('handoff-turn').options?.outputFormat).toEqual({
      type: 'json_schema',
      schema: WORKFLOW_OUTPUT_SCHEMAS.handoff,
    });
    expect(schemaOf('diagnosis-turn')).toBe(WORKFLOW_OUTPUT_SCHEMAS.diagnosis);
    expect(schemaOf('planner-turn')).toBe(WORKFLOW_OUTPUT_SCHEMAS.planner);
    expect(schemaOf('review-turn')).toBe(WORKFLOW_OUTPUT_SCHEMAS.review);
    expect(scenario('handoff-done-turn').prompt).toContain('an empty list');
    expect(scenario('handoff-turn').prompt).toContain('["routes","screens"]');
    expect(scenario('fix-turn').files['check.mjs']).toBe(CHECK_SCRIPT);
  });

  it('keeps a recording only when it ended with the fields the tests read', () => {
    const requires = scenario('handoff-turn').requires;
    expect(requires?.([], ended(null))).toEqual(['a result with structured_output']);
    expect(requires?.([], [{ type: 'assistant' }])).toEqual(['a result with structured_output']);
    expect(requires?.([], ended({ status: 'done', summary: 's' }))).toEqual([
      'structured_output.filesChanged',
      'structured_output.remaining',
    ]);
    expect(
      requires?.([], ended({ status: 'done', summary: 's', filesChanged: [], remaining: [] })),
    ).toEqual([]);
  });

  it('writes a verification that passes only once answer.txt holds 42', () => {
    expect(CHECK_SCRIPT).toContain("answer === '42'");
    expect(CHECK_SCRIPT).toContain('process.exit(1);');
  });
});
