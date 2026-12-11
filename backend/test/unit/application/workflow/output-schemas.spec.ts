import fs from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { DIAGNOSIS_DIALECT, REVIEW_DIALECT } from '@application/workflow';
import { HANDOFF_DIALECT, jsonSchemaOf, outputMismatch } from '@domain/workflow';
import { loadFixture } from '../../../fakes/agent-sdk/fixture';

/** The planner of the work item model (plan 34, B-27). */
const PLANNER_DIALECT = { batches: { type: 'list', of: 'text' } };

/** The schemas the recorder of `scripts/` asks the real agent for (plan 34, B-37). */
const recorded = JSON.parse(
  fs.readFileSync(
    path.join(__dirname, '../../../../../scripts/lib/workflow-output-schemas.json'),
    'utf8',
  ),
) as Record<string, unknown>;

/** The structured output a recording ended with. */
function outputOf(name: string): Record<string, unknown> {
  const messages = (loadFixture(name) as unknown as { messages: Record<string, unknown>[] })
    .messages;
  const result = messages.filter((message) => message['type'] === 'result').at(-1);
  return result?.['structured_output'] as Record<string, unknown>;
}

describe('the recordings of the chained work — plan 34, B-37', () => {
  it('asks the real agent for the very schemas the backend sends', () => {
    expect(recorded).toEqual({
      handoff: jsonSchemaOf(HANDOFF_DIALECT),
      diagnosis: jsonSchemaOf(DIAGNOSIS_DIALECT),
      planner: jsonSchemaOf(PLANNER_DIALECT),
      review: jsonSchemaOf(REVIEW_DIALECT),
    });
  });

  it.each([
    ['handoff-turn', HANDOFF_DIALECT],
    ['handoff-partial-turn', HANDOFF_DIALECT],
    ['handoff-done-turn', HANDOFF_DIALECT],
    ['fix-turn', HANDOFF_DIALECT],
    ['diagnosis-turn', DIAGNOSIS_DIALECT],
    ['planner-turn', PLANNER_DIALECT],
    ['review-turn', REVIEW_DIALECT],
  ] as const)('%s ends with an output the backend reads', (name, dialect) => {
    expect(outputMismatch(dialect, outputOf(name))).toBeNull();
  });

  it('keeps the remaining of a repeat shrinking to nothing — S-212', () => {
    expect(
      ['handoff-turn', 'handoff-partial-turn', 'handoff-done-turn'].map(
        (name) => (outputOf(name)['remaining'] as string[]).length,
      ),
    ).toEqual([2, 1, 0]);
  });

  it('the hand-written invalid note does not fit, as the backend must refuse it', () => {
    expect(outputMismatch(HANDOFF_DIALECT, outputOf('invalid-handoff-turn'))).not.toBeNull();
  });
});
