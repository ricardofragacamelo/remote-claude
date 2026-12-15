import { describe, expect, it } from 'vitest';

import { AjvWorkflowSchema } from '@adapter/outbound/workflow/ajv-workflow.schema';
import { rawOf, workflowText } from '../../../../support/workflow/workflows';

const schema = new AjvWorkflowSchema();

const STEPS = 'steps:\n  a: { action: notify, message: m }\n';

/** The text of a workflow whose `layout` is [layout], a YAML flow map. */
function withLayout(layout: string): unknown {
  return rawOf(workflowText(`${STEPS}layout: ${layout}`));
}

/** A `$notes` list of [count] notes, each with a text of [length] characters. */
function notes(count: number, length = 1): string {
  const text = 'n'.repeat(length);
  return `[${Array.from({ length: count }, (_, index) => `{ id: n${String(index)}, x: 1, y: 2, text: ${text} }`).join(', ')}]`;
}

describe('the layout of a workflow: its direction and its notes — plan 40, B-02, D-01', () => {
  it('takes `$direction` down and right, and refuses another — S-03', () => {
    expect(schema.check(withLayout('{ $direction: right }'))).toEqual([]);
    expect(schema.check(withLayout('{ $direction: down, a: { x: 1, y: 2 } }'))).toEqual([]);

    const issues = schema.check(withLayout('{ $direction: diagonal }'));
    expect(issues).toHaveLength(1);
    expect(issues[0]?.path).toEqual(['layout', '$direction']);
  });

  it('takes 0, 1 and 50 notes, and refuses the 51st — S-04', () => {
    for (const count of [0, 1, 50]) {
      expect(schema.check(withLayout(`{ $notes: ${notes(count)} }`))).toEqual([]);
    }
    const issues = schema.check(withLayout(`{ $notes: ${notes(51)} }`));
    expect(issues.map((issue) => issue.path)).toEqual([['layout', '$notes']]);
  });

  it('takes a note of 2 000 characters, and refuses one of 2 001 — S-04', () => {
    expect(schema.check(withLayout(`{ $notes: ${notes(1, 2000)} }`))).toEqual([]);
    const issues = schema.check(withLayout(`{ $notes: ${notes(1, 2001)} }`));
    expect(issues.map((issue) => issue.path)).toEqual([['layout', '$notes', 0, 'text']]);
  });

  it('refuses a note without its text, or with a field of its own', () => {
    expect(schema.check(withLayout('{ $notes: [{ id: n, x: 1, y: 2 }] }'))).not.toEqual([]);
    expect(
      schema.check(withLayout('{ $notes: [{ id: n, x: 1, y: 2, text: t, color: red }] }')),
    ).not.toEqual([]);
  });

  it('keeps an older text — positions only, or no layout — valid as it was — S-05', () => {
    expect(schema.check(withLayout('{ a: { x: 10, y: 20 } }'))).toEqual([]);
    expect(schema.check(rawOf(workflowText(STEPS)))).toEqual([]);
  });
});
