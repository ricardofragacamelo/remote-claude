import { describe, expect, it } from 'vitest';

import {
  PLAN_32_AVAILABILITY,
  WORKFLOW_AVAILABILITY,
  WorkflowValidator,
} from '@application/workflow';
import type { WorkflowInstallation } from '@application/workflow';
import type { WorkflowAvailability } from '@domain/workflow';
import { AjvWorkflowSchema } from '@adapter/outbound/workflow/ajv-workflow.schema';
import { Re2PatternMatcher } from '@adapter/outbound/workflow/re2-pattern-matcher';
import { YamlWorkflowSourceReader } from '@adapter/outbound/workflow/yaml-workflow-source.reader';
import { ALL_CAPABILITIES } from '../../../support/builders/session.builder';
import { CEILINGS, HOME, workflowText } from '../../../support/workflow/workflows';

function validator(available: WorkflowAvailability = WORKFLOW_AVAILABILITY): WorkflowValidator {
  const installation: WorkflowInstallation = {
    engines: () => new Map([['claude', ALL_CAPABILITIES]]),
    defaultEngine: () => 'claude',
    ceilings: CEILINGS,
    home: HOME,
    availability: () => available,
    matcher: new Re2PatternMatcher(),
  };
  return new WorkflowValidator(
    new YamlWorkflowSourceReader(),
    new AjvWorkflowSchema(),
    installation,
    { allowed: () => Promise.resolve(true) },
  );
}

const ON_QUESTION = 'trigger: { on: session.questionAsked }';
const answer = (fields: string) =>
  workflowText(`steps:\n  answer:\n    action: question.answer\n${fields}`, ON_QUESTION);

/** The answer steps through the whole validation — the shape, then the rules (plan 35, B-09). */
describe('an answer step, validated whole — plan 35, B-09', () => {
  it('takes exactly one of a fixed answer, a `from` and a responder — S-42', async () => {
    for (const fields of [
      '    answers: { Packages: pnpm }',
      '    responder: { prompt: architect }',
    ]) {
      const result = await validator().check(answer(fields), 'u');
      expect(result.errors, fields).toEqual([]);
    }
    const fromEarlier = workflowText(
      'steps:\n  pick: { action: notify, message: m }\n  answer:\n    action: question.answer\n    from: "{{ steps.pick.output.message }}"',
      ON_QUESTION,
    );
    expect((await validator().check(fromEarlier, 'u')).errors).toEqual([]);
    for (const fields of [
      '    answers: { Packages: pnpm }\n    responder: { prompt: architect }',
      '    respondWithin: 1m',
    ]) {
      expect((await validator().check(answer(fields), 'u')).valid).toBe(false);
    }
  });

  it('refuses Permitir tudo after a plan with why, not with the schema`s word — S-46', async () => {
    const text = workflowText(
      'steps:\n  decide: { action: plan.decide, decision: approve, thenMode: allowAll }',
      'trigger: { on: session.planProposed }',
    );

    const result = await validator().check(text, 'u');

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual([
      expect.objectContaining({ messageKey: 'workflow.error.thenModeNotAllowed' }),
    ]);
  });

  it('is an action this installation does not run where plan 35 has not arrived — S-50', async () => {
    const result = await validator(PLAN_32_AVAILABILITY).check(
      answer('    answers: { Packages: pnpm }'),
      'u',
    );

    expect(result.errors).toEqual([
      expect.objectContaining({
        messageKey: 'workflow.error.actionUnavailable',
        params: { action: 'question.answer', plan: 35 },
      }),
    ]);
  });
});
