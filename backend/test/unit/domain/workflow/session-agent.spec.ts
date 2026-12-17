import { describe, expect, it } from 'vitest';

import { sessionAgent } from '@domain/workflow';
import { definitionOf, workflowText } from '../../../support/workflow/workflows';

const STEP = 'steps:\n  tell: { action: notify, message: hi }';

/** The definition of a workflow whose top says [head] of its agent. */
function definition(head: string) {
  return definitionOf(workflowText(STEP, `trigger: { on: manual }\n${head}`)).definition;
}

describe('the agent a session of a workflow runs as — engine, model and effort', () => {
  it('reads the agent of the top of the text, and nothing where it says nothing', () => {
    expect(definition('engine: claude\nmodel: opus\neffort: high')).toMatchObject({
      engine: 'claude',
      model: 'opus',
      effort: 'high',
    });
    expect(definition('')).toMatchObject({ engine: null, model: null, effort: null });
  });

  it('takes what the step wrote over the workflow`s', () => {
    const top = definition('engine: claude\nmodel: opus\neffort: high');

    expect(sessionAgent(top, { model: 'sonnet', effort: 'low' })).toEqual({
      engine: 'claude',
      model: 'sonnet',
      effort: 'low',
    });
  });

  it('gives a session of the workflow`s agent the workflow`s model and effort where it names none', () => {
    const top = definition('engine: claude\nmodel: opus\neffort: high');

    expect(sessionAgent(top, {})).toEqual({ engine: 'claude', model: 'opus', effort: 'high' });
    expect(sessionAgent(top, { engine: 'claude', effort: null })).toEqual({
      engine: 'claude',
      model: 'opus',
      effort: 'high',
    });
  });

  it('never gives another agent the workflow`s model nor effort — its own defaults apply', () => {
    const top = definition('engine: claude\nmodel: opus\neffort: high');

    expect(sessionAgent(top, { engine: 'other' })).toEqual({
      engine: 'other',
      model: null,
      effort: null,
    });
  });

  it('leaves everything to the defaults when nothing is written anywhere', () => {
    expect(sessionAgent(definition(''), {})).toEqual({ engine: null, model: null, effort: null });
  });
});
