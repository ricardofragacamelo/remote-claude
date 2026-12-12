import fs from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  DIAGNOSIS_DIALECT,
  REVIEW_DIALECT,
  answerDialect,
  questionsOf,
  reviewDialect,
} from '@application/workflow';
import { HANDOFF_DIALECT, jsonSchemaOf, outputMismatch } from '@domain/workflow';
import { loadFixture } from '../../../fakes/agent-sdk/fixture';

/** The planner of the work item model (plan 34, B-27). */
const PLANNER_DIALECT = { batches: { type: 'list', of: 'text' } };

/** The question `plan-turn` asks — what the responder of the recordings answers (plan 35, B-25). */
const README_ANGLE = {
  kind: 'question',
  questions: [
    {
      id: 'q1',
      header: 'README angle',
      prompt: 'p',
      multiSelect: false,
      options: [
        { label: "Describe only what's true (Recommended)", description: '' },
        { label: 'Frame it as a starting point', description: '' },
        { label: "I'll tell you the purpose", description: '' },
      ],
    },
  ],
};
const RESPONDER_DIALECT = answerDialect(questionsOf(README_ANGLE), true);
const REVIEWER_DIALECT = reviewDialect(true);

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
      responder: jsonSchemaOf(RESPONDER_DIALECT),
      reviewer: jsonSchemaOf(REVIEWER_DIALECT),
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
    ['responder-turn', RESPONDER_DIALECT],
    ['responder-unsure-turn', RESPONDER_DIALECT],
    ['responder-low-turn', RESPONDER_DIALECT],
    ['reviewer-approve-turn', REVIEWER_DIALECT],
    ['reviewer-reject-turn', REVIEWER_DIALECT],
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

  it('records what each responder said — sure, unsure, doubtful; approve and reject — S-113', () => {
    expect(outputOf('responder-turn')).toMatchObject({
      q1: "Describe only what's true (Recommended)",
      confidence: 'high',
    });
    expect(outputOf('responder-unsure-turn')).toMatchObject({ q1: 'unsure' });
    expect(outputOf('responder-low-turn')).toMatchObject({ confidence: 'low' });
    expect(outputOf('reviewer-approve-turn')).toMatchObject({ decision: 'approve' });
    expect(outputOf('reviewer-reject-turn')).toMatchObject({ decision: 'reject' });
    expect(outputMismatch(RESPONDER_DIALECT, outputOf('responder-invalid-turn'))).not.toBeNull();
  });
});
