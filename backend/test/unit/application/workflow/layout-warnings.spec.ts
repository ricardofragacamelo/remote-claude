import { describe, expect, it } from 'vitest';

import { graphInstallation, graphTools } from '../../../support/workflow/graph-tools';
import { workflowText } from '../../../support/workflow/workflows';

const STEPS = 'steps:\n  a: { action: notify, message: m }\n';

async function checked(layout: string) {
  const { validator } = graphTools({ shapes: graphInstallation(['notify']) });
  return validator.check(workflowText(`${STEPS}layout: ${layout}`), 'u1');
}

describe('the warnings of the layout block — plan 40, B-06, D-06', () => {
  it('warns of a note whose id another has, at its place, and stays valid — S-22', async () => {
    const result = await checked(
      '{ $notes: [{ id: n1, x: 1, y: 2, text: a }, { id: n1, x: 3, y: 4, text: b }] }',
    );

    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([
      expect.objectContaining({
        path: 'layout.$notes[1]',
        messageKey: 'workflow.warning.noteRepeated',
        params: { id: 'n1' },
      }),
    ]);
  });

  it('refuses a note whose place is no number, and still draws the text by its sketch — S-23', async () => {
    const result = await checked('{ $notes: [{ id: n1, x: .nan, y: 2, text: a }] }');

    expect(result.valid).toBe(false);
    expect(result.errors.map((error) => [error.path, error.messageKey])).toEqual([
      ['layout.$notes[0].x', 'workflow.error.invalidType'],
    ]);
    expect(result.sketch).not.toBeNull();
  });

  it('says nothing of notes that are fine, nor of a text with no layout', async () => {
    expect((await checked('{ $notes: [{ id: n1, x: 1, y: 2, text: a }] }')).warnings).toEqual([]);
    expect((await checked('{ $direction: right }')).warnings).toEqual([]);
  });

  it('refuses a direction outside the two, as an error of the schema', async () => {
    const result = await checked('{ $direction: up }');

    expect(result.valid).toBe(false);
    expect(result.errors.map((error) => error.path)).toEqual(['layout.$direction']);
  });
});
