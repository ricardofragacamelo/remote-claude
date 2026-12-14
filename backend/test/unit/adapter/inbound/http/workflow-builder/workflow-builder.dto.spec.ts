import { describe, expect, it } from 'vitest';

import {
  builderTurnSchema,
  conversationIdSchema,
  openConversationSchema,
} from '@adapter/inbound/http/workflow-builder/workflow-builder.dto';

const OPEN = { workflowId: 'W1', workspace: '/home/someone/app', locale: 'en' };

describe('what the assistant routes take — plan 38, B-03', () => {
  it('opens with a folder, a language and, optionally, a model — S-03', () => {
    expect(openConversationSchema.parse(OPEN)).toEqual({ ...OPEN, model: null });
    expect(openConversationSchema.parse({ ...OPEN, model: 'big', locale: 'pt-BR' }).model).toBe(
      'big',
    );
  });

  it.each([
    ['an empty folder', { ...OPEN, workspace: '   ' }],
    ['a language it does not speak', { ...OPEN, locale: 'fr' }],
    ['a field too many', { ...OPEN, extra: true }],
    ['no workflow', { workspace: '/w', locale: 'en' }],
    ['an empty model', { ...OPEN, model: '' }],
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
});
