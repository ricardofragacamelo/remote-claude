import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import { NAME_MAX, starterWorkflow } from '@/features/workflow/lib/starter';

describe('the text "New workflow" starts from — plan 36, D-50', () => {
  it('is the format, the name, a manual trigger and one step that notifies', () => {
    expect(parse(starterWorkflow('Review the plan', 'The first step.'))).toEqual({
      format: 'remote-claude/workflow@1',
      name: 'Review the plan',
      trigger: { on: 'manual' },
      steps: { start: { action: 'notify', message: 'The first step.' } },
    });
  });

  it('keeps a name that YAML would read otherwise, word for word', () => {
    for (const name of ['a: b # c', 'yes', '- item', '"quoted" \\ and \'single\'', '123', 'Ação']) {
      expect(parse(starterWorkflow(name, 'x: y')).name).toBe(name);
      expect(parse(starterWorkflow(name, 'x: y')).steps.start.message).toBe('x: y');
    }
  });

  it('accepts names up to the longest the format allows', () => {
    expect(NAME_MAX).toBe(120);
    const longest = 'n'.repeat(NAME_MAX);
    expect(parse(starterWorkflow(longest, 'm')).name).toBe(longest);
  });
});
