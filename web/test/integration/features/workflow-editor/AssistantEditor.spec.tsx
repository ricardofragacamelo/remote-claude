import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { WorkflowBuilderConversation } from '@remote-claude/contracts';

import { WorkflowEditor } from '@/features/workflow-editor';
import type { WorkflowEditorProps } from '@/features/workflow-editor';
import {
  forgetWorkflowModels,
  textOfWorkflow,
} from '@/features/workflow-editor/lib/workflow-models';
import { useReviewsStore } from '@/features/workflow-editor/store/reviews.store';
import { setCanvasLoader } from '@/features/workflow-flow';
import type { WorkflowGraphViewProps } from '@/features/workflow-flow';
import { api } from '@/shared/api/api';
import { AppError } from '@/shared/api/errors';
import { writeVisitor } from '@/shared/lib/visitor-storage';
import { anEngineList } from '../../../support/engines';
import { render, translator } from '../../../support/render';
import { DEFAULTS } from '../../../support/claude-settings';
import { aBuilderTurn, aConversation } from '../../../support/workflow-builder';
import { aDetail, aVersion } from '../../../support/workflow-definitions';
import { aValidation, anAction, anEditorBackend } from '../../../support/workflow-editor';
import { aGraph, aNode, anEdge } from '../../../support/workflow-graph';

vi.mock('@/features/editor', async (original) => ({
  ...(await original<typeof import('@/features/editor')>()),
  TextDiff: () => <div data-testid="diff" />,
}));

const t = translator('en');
const TEXT = `format: remote-claude/workflow@1
name: review
trigger: { on: manual }
steps:
  first:
    action: notify
    message: one
`;
const PROPOSED = TEXT.replace('message: one', 'message: ONE').concat(
  '  second:\n    action: notify\n    message: two\n',
);
const GRAPH = aGraph(
  [aNode('$trigger', 'trigger'), aNode('first', 'notify')],
  [anEdge('$trigger', 'first')],
);
const PROPOSED_GRAPH = aGraph(
  [...GRAPH.nodes, aNode('second', 'notify', { x: 0, y: 200 })],
  [...GRAPH.edges, anEdge('first', 'second')],
);

const nodeNamed = (id: string) => `node ${id}`;
const itemNamed = (label: string) => `menu ${label}`;

/** A canvas that says what it was given: its marks, its links, and whether it edits. */
function Canvas(props: WorkflowGraphViewProps): React.JSX.Element {
  return (
    <div role="group" aria-label={props.label} data-editing={String(props.editing !== undefined)}>
      {props.graph.nodes.map((node) => (
        <button
          key={node.id}
          type="button"
          data-mark={props.marks?.get(node.id)}
          aria-pressed={props.selected === node.id}
          onClick={() => {
            props.onSelect(node.id);
          }}
        >
          {nodeNamed(node.id)}
        </button>
      ))}
      <span data-testid="links">{[...(props.newLinks ?? [])].join(' ')}</span>
      {props.editing?.menuOf('first').map((item) => (
        <button key={item.key} type="button" onClick={item.onSelect}>
          {itemNamed(item.label)}
        </button>
      ))}
    </div>
  );
}

afterEach(() => {
  forgetWorkflowModels();
  setCanvasLoader();
  useReviewsStore.setState({ byVersion: new Map() });
  vi.restoreAllMocks();
  localStorage.clear();
});

/** What the panel of the assistant reads besides its conversation. */
function readOf(path: string): unknown {
  if (path === '/engines') {
    return anEngineList();
  }
  if (path === '/workspaces/open-folders') {
    return { folders: [{ path: '/srv/app' }] };
  }
  if (/^\/engines\/.*\/defaults/.test(path)) {
    return DEFAULTS;
  }
  return /^\/(workspaces\/recent|engines\/)/.test(path) ? { folders: [], models: [] } : undefined;
}

type Answer = () => WorkflowBuilderConversation | AppError;

/** The editor of `wf-1`, with the assistant answering each opening and each request in turn. */
function open(
  answers: { open?: Answer; turn?: Answer } = {},
  props: Partial<WorkflowEditorProps> = {},
) {
  const sent: [string, unknown][] = [];
  const version = { ...aVersion(3, TEXT), graph: GRAPH };
  const reply = (answer: Answer): Promise<unknown> => {
    const value = answer();
    return value instanceof AppError ? Promise.reject(value) : Promise.resolve(value);
  };
  anEditorBackend({
    details: { 'wf-1': aDetail('wf-1', version, { name: 'review' }) },
    actions: [anAction('notify', { node: 'notify' })],
    validate: (yaml) => Promise.resolve(aValidation(yaml === PROPOSED ? PROPOSED_GRAPH : GRAPH)),
    answer: (verb, path, body) => {
      const read = readOf(path);
      if (read !== undefined) {
        return Promise.resolve(read);
      }
      if (path.startsWith('/workflow-builder/conversations')) {
        if (verb === 'post') {
          sent.push([path.endsWith('/turns') ? 'turn' : 'open', body]);
        }
        return path.endsWith('/turns')
          ? reply(answers.turn ?? (() => aConversation()))
          : reply(answers.open ?? (() => aConversation()));
      }
      return undefined;
    },
  });
  vi.spyOn(api, 'delete').mockResolvedValue(undefined);
  setCanvasLoader(() => Promise.resolve(Canvas));
  writeVisitor('workflowBuilder.folder.wf-1', '/srv/app');
  render(<WorkflowEditor workflowId="wf-1" onBack={vi.fn()} {...props} />);
  return { sent, user: userEvent.setup() };
}

const column = () => screen.findByRole('region', { name: t('workflowEditor.builder.title') });
const drawing = () =>
  screen.findByRole('group', { name: t('workflowEditor.flow.canvasLabel', { name: 'review' }) });
const preview = () => screen.queryByRole('region', { name: t('workflowEditor.preview.title') });
const proposed = (more: object = {}) =>
  aConversation({
    turns: [
      aBuilderTurn({
        proposal: {
          yaml: PROPOSED,
          valid: true,
          errors: [],
          rounds: 0,
          graph: PROPOSED_GRAPH,
          ...more,
        },
      }),
    ],
  });

/** The editor with a conversation going on, opened from elsewhere. */
async function withConversation(conversation: WorkflowBuilderConversation) {
  const opened = open({ open: () => conversation }, { assistant: { conversation: 'c1' } });
  await column();
  await waitFor(() => {
    expect(textOfWorkflow('wf-1')).toBe(TEXT);
  });
  return opened;
}

describe('the proposal on the drawing — plan 41, B-08', () => {
  it('marks what changes, edits nothing, and goes back — S-43, S-46, S-49', async () => {
    const { user } = await withConversation(proposed());
    expect((await drawing()).dataset['editing']).toBe('true');
    await user.click(screen.getByRole('button', { name: t('workflowEditor.preview.see') }));

    const region = preview() as HTMLElement;
    const canvas = within(region).getByRole('group', {
      name: t('workflowEditor.preview.canvasLabel', { name: 'review' }),
    });
    expect(canvas.dataset['editing']).toBe('false');
    const mark = (name: string) =>
      within(canvas).getByRole('button', { name: `node ${name}` }).dataset['mark'];
    expect([mark('first'), mark('second')]).toEqual(['changed', 'added']);
    expect(within(canvas).getByTestId('links')).toHaveTextContent('first>second:next');
    const legend = within(region).getByRole('list', { name: t('workflowEditor.preview.legend') });
    expect(legend).toHaveTextContent(`${t('workflowEditor.preview.added', { count: 1 })}second`);
    expect(region).toHaveTextContent(t('workflowEditor.preview.renamed'));
    await user.click(within(canvas).getByRole('button', { name: 'node first' }));

    await user.click(
      within(region).getByRole('button', { name: t('workflowEditor.preview.close') }),
    );
    expect(preview()).toBeNull();
    expect((await drawing()).dataset['editing']).toBe('true');
  });

  it('applies from the drawing as from the card, named in the history — S-50', async () => {
    const { user } = await withConversation(proposed());
    await user.click(screen.getByRole('button', { name: t('workflowEditor.preview.see') }));
    await user.click(screen.getByRole('button', { name: t('workflowEditor.preview.apply') }));
    await waitFor(() => {
      expect(textOfWorkflow('wf-1')).toBe(PROPOSED);
    });
    expect(preview()).toBeNull();
    expect(
      screen.getByRole('button', { name: t('workflowEditor.builder.applied') }),
    ).toBeDisabled();
    screen.getByRole('button', { name: t('workflowEditor.top.history') }).focus();
    await user.keyboard('{Enter}');
    expect(
      await screen.findByRole('menuitem', { name: t('workflowEditor.history.proposal') }),
    ).toBeVisible();
  });

  it('shows the sketch of one with problems, and how many; discarding closes it — S-48', async () => {
    const issue = {
      path: '',
      line: null,
      column: null,
      messageKey: 'workflow.error.notYaml',
      params: {},
    };
    const { user } = await withConversation(
      proposed({
        yaml: 'format: remote-claude/workflow@1\nname: other\ntrigger: { on: manual }\n',
        valid: false,
        errors: [issue],
      }),
    );
    await user.click(screen.getByRole('button', { name: t('workflowEditor.preview.see') }));
    expect(preview()).toHaveTextContent(t('workflowEditor.builder.invalid', { count: 1 }));
    expect(preview()).toHaveTextContent(t('workflowEditor.preview.top', { fields: 'name' }));
    await user.click(screen.getByRole('button', { name: t('workflowEditor.preview.discard') }));
    expect(preview()).toBeNull();
    expect(
      screen.queryByRole('article', { name: t('workflowEditor.builder.proposal') }),
    ).toBeNull();
  });
});

describe('asking about a step — plan 41, B-10', () => {
  const chip = () => screen.findByRole('list', { name: t('workflowEditor.ask.chips') });

  it('opens the column with the step from its menu, and sends it — S-57, S-58', async () => {
    const { sent, user } = await withConversation(aConversation());
    await user.click(
      await screen.findByRole('button', { name: `menu ${t('workflowEditor.ask.about')}` }),
    );
    expect(await chip()).toHaveTextContent('first');
    const box = screen.getByRole('textbox', { name: t('workflowEditor.builder.prompt') });
    await waitFor(() => {
      expect(box).toHaveFocus();
    });
    // The columns read every click of the page by its place, and here all of it is at 0,0: no click.
    await user.keyboard('why?{Enter}');
    await waitFor(() => {
      expect(sent).toEqual([['turn', { prompt: 'why?', yaml: TEXT, focus: 'first' }]]);
    });
  });

  it('asks from the inspector too — S-57', async () => {
    const { user } = await withConversation(aConversation());
    await user.click(await screen.findByRole('button', { name: 'node first' }));
    await user.click(screen.getByRole('button', { name: t('workflowEditor.ask.about') }));
    expect(await chip()).toHaveTextContent('first');
  });
});

describe('explaining from the menu of the bar — plan 41, B-15', () => {
  const explain = async (user: ReturnType<typeof userEvent.setup>) => {
    (await screen.findByRole('button', { name: t('workflowEditor.top.more') })).focus();
    await user.keyboard('{Enter}');
    const item = await screen.findByRole('menuitem', { name: t('workflowEditor.ask.explain') });
    item.focus();
    await user.keyboard('{Enter}');
  };
  const ask = { prompt: t('workflowEditor.ask.explainPrompt'), intent: 'explain', yaml: TEXT };

  it('opens a conversation on the folder kept, and sends in the one there is — S-83', async () => {
    const { sent, user } = open();
    await explain(user);
    await waitFor(() => {
      expect(sent.map(([what]) => what)).toEqual(['open', 'turn']);
    });
    expect(sent[1]?.[1]).toEqual(ask);
    await column();
    await explain(user);
    await waitFor(() => {
      expect(sent).toHaveLength(3);
    });
  });
});

describe('a run that failed, in the editor — plan 41, B-14', () => {
  const entry = { diagnose: { runId: 'r1', version: 2 } };
  const diagnosing = () => aConversation({ purpose: 'diagnose', runId: 'r1' });

  it('starts by itself, with its first request, and says the versions differ — S-78, S-79', async () => {
    const { sent } = open({ open: diagnosing, turn: diagnosing }, { assistant: entry });
    await column();
    await waitFor(() => {
      expect(sent).toHaveLength(2);
    });
    expect(sent[0]).toEqual([
      'open',
      {
        workflowId: 'wf-1',
        workspace: null,
        engine: null,
        model: null,
        effort: null,
        locale: 'en',
        purpose: 'diagnose',
        runId: 'r1',
      },
    ]);
    expect(sent[1]?.[1]).toEqual({
      prompt: t('workflowEditor.ask.diagnosePrompt'),
      yaml: TEXT,
    });
    expect(
      screen.getByText(t('workflowEditor.diagnose.otherVersion', { ran: 2, version: 3 })),
    ).toBeVisible();
  });

  it('asks for a folder when the run has none, and starts about the run then — S-100', async () => {
    let refused = false;
    const { sent, user } = open(
      {
        open: () => {
          if (refused) {
            return diagnosing();
          }
          refused = true;
          return new AppError(
            'WORKFLOW_BUILDER_FOLDER_NEEDED',
            'workflow.error.builderFolderNeeded',
            't',
          );
        },
        turn: diagnosing,
      },
      { assistant: entry },
    );
    expect(await screen.findByText(t('workflow.error.builderFolderNeeded'))).toBeVisible();
    await user.click(screen.getByRole('button', { name: t('workflowEditor.builder.start') }));
    await waitFor(() => {
      expect(sent).toHaveLength(3);
    });
    expect(sent[1]?.[1]).toMatchObject({ workspace: '/srv/app', purpose: 'diagnose', runId: 'r1' });
  });
});

describe('the editor opened on a step — plan 41, S-96', () => {
  it('chooses it once, and leaves the choice to the person after', async () => {
    const { user } = open({}, { step: 'first' });
    const node = await screen.findByRole('button', { name: 'node first' });
    await waitFor(() => {
      expect(node).toHaveAttribute('aria-pressed', 'true');
    });
    await user.click(screen.getByRole('button', { name: 'node $trigger' }));
    expect(node).toHaveAttribute('aria-pressed', 'false');
  });
});

describe('the review of an activation in the editor — plan 41, B-13', () => {
  it('asks in the conversation there is, and a finding closes the review on its step — S-73, S-74', async () => {
    let turns = 0;
    const { sent, user } = open(
      {
        turn: () => {
          turns += 1;
          return aConversation({
            turns: [
              aBuilderTurn({
                id: `r${String(turns)}`,
                intent: 'review',
                findings: [{ severity: 'high', step: 'first', text: 'a loop' }],
              }),
            ],
          });
        },
      },
      { assistant: { conversation: 'c1' } },
    );
    await column();
    await user.click(screen.getByRole('button', { name: t('workflowEditor.top.saveAndActivate') }));
    const review = await screen.findByRole('region', { name: t('workflowEditor.review.title') });
    await user.click(within(review).getByRole('button', { name: t('workflowEditor.review.ask') }));
    await user.click(
      await within(review).findByRole('button', {
        name: t('workflowEditor.findings.seeStep', { step: 'first' }),
      }),
    );
    expect(sent).toEqual([
      ['turn', { prompt: t('workflowEditor.ask.reviewPrompt'), intent: 'review', yaml: TEXT }],
    ]);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await screen.findByRole('button', { name: 'node first' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await act(() => Promise.resolve());
  });
});
