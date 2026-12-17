import { describe, expect, it } from 'vitest';

import { bySeverity, severityOf } from '@/features/workflow-editor/lib/findings';
import { followStep } from '@/features/workflow-editor/lib/followed-step';
import { proposalDiff } from '@/features/workflow-editor/lib/proposal-diff';
import { QUICK_ASKS, turnOf } from '@/features/workflow-editor/lib/quick-asks';
import { descriptionOf } from '@/features/workflow-editor/lib/step-reading';
import { aGraph, aNode, anEdge } from '../../../support/workflow-graph';

const TEXT = `format: remote-claude/workflow@1
name: review
trigger: { on: manual }
steps:
  first:
    action: notify
    message: one
  second:
    action: notify
    message: two
`;
const GRAPH = aGraph(
  [aNode('first', 'notify', { x: 0, y: 0 }), aNode('second', 'notify', { x: 0, y: 200 })],
  [anEdge('first', 'second')],
);

describe('what a proposal changes on the drawing — plan 41, B-08', () => {
  it('tells a step added, one taken out and one changed, and draws the one taken out — S-43', () => {
    const after = {
      text: TEXT.replace('message: one', 'message: ONE').replace('second:', 'third:'),
      graph: aGraph(
        [aNode('first', 'notify', { x: 0, y: 0 }), aNode('third', 'notify', { x: 400, y: 0 })],
        [anEdge('first', 'third')],
      ),
    };
    const diff = proposalDiff({ text: TEXT, graph: GRAPH }, after);

    expect(diff.steps).toEqual({ added: ['third'], removed: ['second'], changed: ['first'] });
    expect([...diff.marks]).toEqual([
      ['third', 'added'],
      ['second', 'removed'],
      ['first', 'changed'],
    ]);
    // Where it was: nothing stands there in the proposal.
    expect(diff.graph.nodes.find((node) => node.id === 'second')?.position).toMatchObject({
      x: 0,
      y: 200,
    });
    expect(diff.same).toBe(false);
  });

  it('puts a step taken out beside the drawing when its place is taken, and out of a group gone', () => {
    const before = {
      text: TEXT,
      graph: aGraph(
        [aNode('first', 'notify'), aNode('second', 'notify', { x: 0, y: 0 }, { group: 'gone' })],
        [],
      ),
    };
    const after = {
      text: TEXT.slice(0, TEXT.indexOf('  second:')),
      graph: aGraph([aNode('first', 'notify', { x: 0, y: 0 })], []),
    };
    const second = proposalDiff(before, after).graph.nodes.find((node) => node.id === 'second');
    expect(second?.position.x).toBe(260);
    expect(second?.group).toBeNull();
  });

  it('takes the quotes, the order of the keys and the comments as no change — S-44', () => {
    const text = `# mine\n${TEXT}`
      .replace('    action: notify\n    message: one', '    message: "one"\n    action: notify')
      .replace('name: review', "name: 'review'");
    const diff = proposalDiff({ text: TEXT, graph: GRAPH }, { text, graph: GRAPH });
    expect(diff.same).toBe(true);
    expect(diff.marks.size).toBe(0);
  });

  it('shows a step renamed as one taken out and one added — S-45', () => {
    const text = TEXT.replace('second:', 'other:');
    expect(proposalDiff({ text: TEXT, graph: GRAPH }, { text, graph: GRAPH }).steps).toEqual({
      added: ['other'],
      removed: ['second'],
      changed: [],
    });
  });

  it('marks only the links that are new — S-46', () => {
    const after = {
      text: TEXT,
      graph: aGraph(GRAPH.nodes, [
        anEdge('first', 'second'),
        anEdge('second', 'first', 'loopBack'),
      ]),
    };
    expect([...proposalDiff({ text: TEXT, graph: GRAPH }, after).links]).toEqual([
      'second>first:loopBack',
    ]);
  });

  it('names the fields of the top that change, never the layout, and reads a text with no step', () => {
    const text = `${TEXT.replace('name: review', 'name: other')}layout:\n  first: { x: 1, y: 2 }\n`;
    const diff = proposalDiff({ text: TEXT, graph: GRAPH }, { text, graph: GRAPH });
    expect(diff.top).toEqual(['name']);
    expect(diff.same).toBe(false);
    expect(
      proposalDiff({ text: 'a: [b', graph: GRAPH }, { text: TEXT, graph: GRAPH }).steps.added,
    ).toEqual(['first', 'second']);
  });

  it('takes a step moved into a group as changed, and the group by itself', () => {
    const grouped = TEXT.replace(
      '  second:\n    action: notify\n    message: two\n',
      '  each:\n    action: foreach\n    steps:\n      second:\n        action: notify\n        message: two\n',
    );
    expect(
      proposalDiff({ text: TEXT, graph: GRAPH }, { text: grouped, graph: GRAPH }).steps,
    ).toEqual({ added: ['each'], removed: [], changed: ['second'] });
    const empty = TEXT.replace('  second:\n    action: notify\n    message: two\n', '  second:\n');
    expect(
      proposalDiff({ text: TEXT, graph: GRAPH }, { text: empty, graph: GRAPH }).steps.changed,
    ).toEqual(['second']);
  });
});

describe('the step a request is about, followed — plan 41, B-10', () => {
  it('stays, is renamed when only one name changed, or is gone — S-59, S-60', () => {
    expect(followStep('a', ['a', 'b'], ['b', 'a', 'c'])).toEqual({ kind: 'same' });
    expect(followStep('a', ['a', 'b'], ['z', 'b'])).toEqual({ kind: 'renamed', name: 'z' });
    expect(followStep('a', ['a', 'b'], ['b'])).toEqual({ kind: 'gone' });
    expect(followStep('a', ['a', 'b'], ['x', 'y'])).toEqual({ kind: 'gone' });
  });
});

describe('the requests of the assistant — plan 41, B-09, B-10', () => {
  it('are four, each with its intent — S-54', () => {
    expect(QUICK_ASKS.map(({ id, intent }) => [id, intent])).toEqual([
      ['explain', 'explain'],
      ['tests', 'build'],
      ['failures', 'build'],
      ['review', 'review'],
    ]);
  });

  it('carry the step and the files only when there are — S-58', () => {
    expect(turnOf({ prompt: 'p' }, 'y')).toEqual({ prompt: 'p', yaml: 'y' });
    expect(turnOf({ prompt: 'p', focus: null, attachments: [] }, 'y')).toEqual({
      prompt: 'p',
      yaml: 'y',
    });
    expect(
      turnOf({ prompt: 'p', intent: 'explain', focus: 'a', attachments: ['x.md'] }, 'y'),
    ).toEqual({ prompt: 'p', yaml: 'y', intent: 'explain', focus: 'a', attachments: ['x.md'] });
  });
});

describe('the findings of a review — plan 41, B-13', () => {
  const finding = (severity: string) => ({
    severity: severity as 'high',
    step: null,
    text: severity,
  });

  it('are grouped by how serious, the worst first, one unknown among the least — S-07, S-73', () => {
    expect(severityOf(finding('awful'))).toBe('low');
    expect(
      bySeverity([finding('low'), finding('high'), finding('awful')]).map((group) => [
        group.severity,
        group.findings.length,
      ]),
    ).toEqual([
      ['high', 1],
      ['low', 2],
    ]);
  });
});

describe('the description of a text — plan 41, B-15', () => {
  it('is read from its top, or is none', () => {
    expect(descriptionOf(`description: "what it does"\n${TEXT}`)).toBe('what it does');
    expect(descriptionOf(TEXT)).toBeNull();
    expect(descriptionOf('just text')).toBeNull();
  });
});
