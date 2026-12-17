import { describe, expect, it } from 'vitest';

import {
  NO_AGENT,
  agentOf,
  effectiveAgent,
  topValues,
} from '@/features/workflow-editor/lib/workflow-agent';

describe('the top of a workflow as values', () => {
  it('reads a map, and nothing from what is not one', () => {
    expect(topValues('name: x\nengine: claude\n')).toEqual({ name: 'x', engine: 'claude' });
    expect(topValues('- a\n- b\n')).toEqual({});
    expect(topValues('just words')).toEqual({});
    expect(topValues('')).toEqual({});
    expect(topValues('name: [unclosed')).toEqual({});
  });
});

describe('the agent some values write — plan 42, agent everywhere', () => {
  it('reads the engine, the model and the effort', () => {
    expect(agentOf({ engine: 'claude', model: 'sonnet', effort: 'high', other: 1 })).toEqual({
      engine: 'claude',
      model: 'sonnet',
      effort: 'high',
    });
  });

  it('reads nothing written, blank or not a text as the default', () => {
    expect(agentOf(undefined)).toEqual(NO_AGENT);
    expect(agentOf({})).toEqual(NO_AGENT);
    expect(agentOf({ engine: '  ', model: 3, effort: null })).toEqual(NO_AGENT);
  });
});

describe('the agent a session runs as — the inheritance from the workflow', () => {
  const workflow = { engine: 'claude', model: 'sonnet', effort: 'high' };

  it("takes the workflow's model and effort for a session of the same engine", () => {
    expect(effectiveAgent({ ...NO_AGENT, engine: 'claude' }, workflow, 'claude')).toEqual({
      engine: 'claude',
      model: 'sonnet',
      effort: 'high',
      inheritedModel: true,
      inheritedEffort: true,
    });
  });

  it('takes the engine of the workflow when the session names none', () => {
    expect(effectiveAgent(NO_AGENT, workflow, 'other')).toMatchObject({
      engine: 'claude',
      model: 'sonnet',
      inheritedModel: true,
    });
  });

  it('never takes the model and effort of a workflow of another engine', () => {
    expect(effectiveAgent({ ...NO_AGENT, engine: 'other' }, workflow, 'claude')).toEqual({
      engine: 'other',
      model: null,
      effort: null,
      inheritedModel: false,
      inheritedEffort: false,
    });
  });

  it("counts the installation's default engine for a workflow that names none", () => {
    const unnamed = { engine: null, model: 'haiku', effort: null };
    expect(effectiveAgent({ ...NO_AGENT, engine: 'claude' }, unnamed, 'claude')).toEqual({
      engine: 'claude',
      model: 'haiku',
      effort: null,
      inheritedModel: true,
      inheritedEffort: false,
    });
    expect(effectiveAgent({ ...NO_AGENT, engine: 'other' }, unnamed, 'claude')).toMatchObject({
      model: null,
      inheritedModel: false,
    });
  });

  it('keeps what the session writes over what the workflow gives', () => {
    expect(
      effectiveAgent({ engine: null, model: 'haiku', effort: 'low' }, workflow, 'claude'),
    ).toEqual({
      engine: 'claude',
      model: 'haiku',
      effort: 'low',
      inheritedModel: false,
      inheritedEffort: false,
    });
  });

  it("runs on the installation's default with no workflow and nothing written", () => {
    expect(effectiveAgent(NO_AGENT, null, 'claude')).toEqual({
      engine: 'claude',
      model: null,
      effort: null,
      inheritedModel: false,
      inheritedEffort: false,
    });
    expect(effectiveAgent(NO_AGENT, null, null).engine).toBeNull();
  });
});
