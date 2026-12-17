import { describe, expect, it } from 'vitest';

import {
  bindConversationSchema,
  builderTurnSchema,
  conversationIdSchema,
  openConversationSchema,
} from '@adapter/inbound/http/workflow-builder/workflow-builder.dto';

const OPEN = { workflowId: 'W1', workspace: '/home/someone/app', locale: 'en' };

describe('what the assistant routes take — plan 38, B-03', () => {
  it('opens with a folder, a language and, optionally, the agent — engine, model, effort — S-03, ADR-034', () => {
    expect(openConversationSchema.parse(OPEN)).toEqual({
      ...OPEN,
      engine: null,
      model: null,
      effort: null,
      purpose: 'build',
      runId: null,
    });
    expect(
      openConversationSchema.parse({
        ...OPEN,
        engine: 'claude',
        model: 'big',
        effort: 'high',
        locale: 'pt-BR',
      }),
    ).toMatchObject({ engine: 'claude', model: 'big', effort: 'high' });
  });

  it.each([
    ['an empty folder', { ...OPEN, workspace: '   ' }],
    ['a language it does not speak', { ...OPEN, locale: 'fr' }],
    ['a field too many', { ...OPEN, extra: true }],
    ['no workflow', { workspace: '/w', locale: 'en' }],
    ['an empty model', { ...OPEN, model: '' }],
    ['an empty engine', { ...OPEN, engine: '' }],
    ['an effort that is no text', { ...OPEN, effort: 3 }],
  ])('refuses %s — S-03', (_, body) => {
    expect(openConversationSchema.safeParse(body).success).toBe(false);
  });

  it('takes a request of 1 to 4 000 characters and a text up to its ceiling — S-04', () => {
    expect(builderTurnSchema.safeParse({ prompt: 'p'.repeat(4000), yaml: '' }).success).toBe(true);
    expect(builderTurnSchema.safeParse({ prompt: 'p', yaml: 'y'.repeat(262_144) }).success).toBe(
      true,
    );
  });

  it.each([
    ['an empty request', { prompt: ' ', yaml: '' }],
    ['a request of 4 001', { prompt: 'p'.repeat(4001), yaml: '' }],
    ['a text past the ceiling', { prompt: 'p', yaml: 'y'.repeat(262_145) }],
    ['no text', { prompt: 'p' }],
  ])('refuses %s — S-04', (_, body) => {
    expect(builderTurnSchema.safeParse(body).success).toBe(false);
  });

  it('names a conversation by a short id', () => {
    expect(conversationIdSchema.safeParse('c-1').success).toBe(true);
    expect(conversationIdSchema.safeParse('../x').success).toBe(false);
  });

  it.each([
    ['a new workflow, with only a folder', { purpose: 'create', workspace: '/w' }],
    ['a review of a workflow', { purpose: 'review', workflowId: 'W1', workspace: '/w' }],
    ['a run that failed, with no folder', { purpose: 'diagnose', runId: 'r1' }],
    [
      'a run that failed, in a folder chosen',
      { purpose: 'diagnose', runId: 'r1', workspace: '/w' },
    ],
  ])('opens on %s — 41 · S-06', (_, body) => {
    expect(openConversationSchema.safeParse({ locale: 'en', ...body }).success).toBe(true);
  });

  it.each([
    ['a diagnosis with no run', { purpose: 'diagnose' }, 'runId'],
    ['a build with no workflow', { purpose: 'build', workspace: '/w' }, 'workflowId'],
    ['a review with no folder', { purpose: 'review', workflowId: 'W1' }, 'workspace'],
    [
      'a new one that has a workflow',
      { purpose: 'create', workflowId: 'W1', workspace: '/w' },
      'workflowId',
    ],
    ['a run for a build', { workflowId: 'W1', workspace: '/w', runId: 'r1' }, 'runId'],
    ['a purpose it does not know', { purpose: 'sing', workspace: '/w' }, 'purpose'],
  ])('refuses %s — 41 · S-06', (_, body, field) => {
    const parsed = openConversationSchema.safeParse({ locale: 'en', ...body });
    expect(parsed.error?.issues.map((issue) => issue.path.join('.'))).toContain(field);
  });

  it('takes an intent, a step and up to five files, and builds when nothing is said — 41 · S-05', () => {
    const request = { prompt: 'p', yaml: '' };
    expect(builderTurnSchema.parse(request)).toEqual({
      ...request,
      intent: 'build',
      focus: null,
      attachments: [],
    });
    for (const intent of ['build', 'explain', 'review', 'describe']) {
      expect(builderTurnSchema.safeParse({ ...request, intent }).success).toBe(true);
    }
    const attachments = ['a', 'b', 'c', 'd', 'e'.repeat(512)];
    expect(builderTurnSchema.safeParse({ ...request, focus: 'hello', attachments }).success).toBe(
      true,
    );
  });

  it.each([
    ['six files', { attachments: ['a', 'b', 'c', 'd', 'e', 'f'] }],
    ['a path of 513 characters', { attachments: ['a'.repeat(513)] }],
    ['an intent it does not know', { intent: 'sing' }],
    ['an empty step', { focus: '' }],
  ])('refuses %s — 41 · S-05', (_, extra) => {
    expect(builderTurnSchema.safeParse({ prompt: 'p', yaml: '', ...extra }).success).toBe(false);
  });

  it('is handed to a workflow by its id, and nothing else', () => {
    expect(bindConversationSchema.safeParse({ workflowId: 'W1' }).success).toBe(true);
    expect(bindConversationSchema.safeParse({}).success).toBe(false);
    expect(bindConversationSchema.safeParse({ workflowId: 'W1', name: 'x' }).success).toBe(false);
  });
});
