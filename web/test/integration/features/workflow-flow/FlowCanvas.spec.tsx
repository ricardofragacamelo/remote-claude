import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import { FlowCanvas, FlowLegend, FlowStepList, setCanvasLoader } from '@/features/workflow-flow';
import type { WorkflowGraphViewProps } from '@/features/workflow-flow';
import { reactFlowPage } from '../../../support/react-flow';
import { render, translator } from '../../../support/render';
import { aGraph, aNode, anEdge, reviewGraph } from '../../../support/workflow-graph';
import { edgeText, strokeOf } from '@/features/workflow-flow/components/FlowEdge';
import { gestures } from '@/features/workflow-flow/components/WorkflowGraphView';
import { ACTION_DRAG } from '@/features/workflow-flow';

const t = translator('en');

let restore: () => void = () => undefined;

beforeAll(() => {
  restore = reactFlowPage();
});

afterAll(() => {
  restore();
});

afterEach(() => {
  setCanvasLoader();
  vi.restoreAllMocks();
});

function canvas(props: Partial<WorkflowGraphViewProps> = {}) {
  const onSelect = vi.fn();
  const onOpen = vi.fn();
  const onToggleGroup = vi.fn();
  render(
    <div style={{ width: 800, height: 600 }}>
      <FlowCanvas
        graph={reviewGraph()}
        label="Flow of review"
        selected={null}
        onSelect={onSelect}
        onOpen={onOpen}
        onToggleGroup={onToggleGroup}
        {...props}
      />
    </div>,
  );
  return { onSelect, onOpen, onToggleGroup, user: userEvent.setup() };
}

const nodeOf = (id: string) =>
  document.querySelector<HTMLElement>(`[data-node="${CSS.escape(id)}"]`);

describe('a comparison on the canvas — plan 41, B-08', () => {
  it('says each mark by its word, its icon and its colour, and strikes what goes away — S-43', async () => {
    canvas({
      graph: aGraph(
        [
          aNode('new', 'notify', { x: 0, y: 0 }),
          aNode('old', 'notify', { x: 0, y: 120 }),
          aNode('other', 'notify', { x: 0, y: 240 }),
          aNode('same', 'notify', { x: 0, y: 360 }),
        ],
        [anEdge('new', 'other'), anEdge('other', 'same')],
      ),
      marks: new Map([
        ['new', 'added'],
        ['old', 'removed'],
        ['other', 'changed'],
      ]),
      newLinks: new Set(['new>other:next']),
    });
    await waitFor(() => {
      expect(nodeOf('new')).not.toBeNull();
    });
    for (const [id, mark, tone] of [
      ['new', 'added', 'border-success'],
      ['old', 'removed', 'border-destructive'],
      ['other', 'changed', 'border-warning'],
    ] as const) {
      const node = nodeOf(id) as HTMLElement;
      expect(node.className).toContain(tone);
      expect(node.getAttribute('aria-label')).toContain(t(`workflowFlow.mark.${mark}`));
      expect(node.querySelector(`[data-mark="${mark}"] svg`)).not.toBeNull();
      expect(node).toHaveTextContent(t(`workflowFlow.mark.${mark}`));
    }
    expect(nodeOf('old')?.querySelector('.line-through')).toHaveTextContent('old');
    expect(nodeOf('same')?.querySelector('[data-mark]')).toBeNull();
  });

  it('dashes a new link in the colour of what is added, and no other — S-46', () => {
    const edge = (id: string, newLinks: ReadonlySet<string>) =>
      strokeOf(anEdge('a', 'b'), newLinks.has(id));
    expect(edge('a>b:next', new Set(['a>b:next']))).toContain('stroke-success');
    expect(edge('a>b:next', new Set(['a>b:next']))).toContain('stroke-dasharray');
    expect(edge('a>b:next', new Set())).not.toContain('stroke-success');
  });
});

describe('the nodes and the canvas redrawn — plan 39, B-13, B-14', () => {
  it('draws a step with its name, its kind and the colour of its category — S-65', async () => {
    canvas();
    await waitFor(() => {
      expect(nodeOf('review')).not.toBeNull();
    });
    const review = nodeOf('review') as HTMLElement;
    expect(review).toHaveTextContent('review');
    // The kind in words: in its accessible name at every zoom — on the node itself only near (plan 40, S-105).
    expect(review.getAttribute('aria-label')).toContain(t('workflowFlow.kind.session'));
    expect(review.className).toContain('border-l-flow-agent');
    expect(nodeOf('send-back')?.className).toContain('border-l-flow-notify');
  });

  it('marks a step with errors and lists them in its tooltip, its whole name too — S-66, S-68', async () => {
    const long = 'a-very-long-name-of-a-step-that-does-not-fit-in-the-box';
    canvas({
      graph: aGraph(
        [
          aNode(
            long,
            'notify',
            { x: 0, y: 0 },
            {
              errors: [
                {
                  path: `steps.${long}`,
                  line: 3,
                  column: 1,
                  messageKey: 'workflow.error.missingField',
                  params: { field: 'message' },
                },
              ],
            },
          ),
        ],
        [],
      ),
    });
    await waitFor(() => {
      expect(nodeOf(long)).not.toBeNull();
    });
    const node = nodeOf(long) as HTMLElement;
    expect(node.className).toContain('border-destructive');
    expect(node.querySelector('[title]')).toHaveAttribute(
      'title',
      `${long}\n${t('workflow.error.missingField', { field: 'message' })}`,
    );
  });

  it('shows the minimap from thirteen steps, never below — S-61', async () => {
    const steps = (count: number) =>
      aGraph(
        Array.from({ length: count }, (_, index) =>
          aNode(`s${String(index)}`, 'notify', { x: 0, y: index * 100 }),
        ),
        [],
      );
    canvas({ graph: steps(12) });
    await waitFor(() => {
      expect(nodeOf('s11')).not.toBeNull();
    });
    expect(document.querySelector('.react-flow__minimap')).toBeNull();
  });

  it('shows the minimap with thirteen steps — S-61', async () => {
    canvas({
      graph: aGraph(
        Array.from({ length: 13 }, (_, index) =>
          aNode(`s${String(index)}`, 'notify', { x: 0, y: index * 100 }),
        ),
        [],
      ),
    });
    await waitFor(() => {
      expect(document.querySelector('.react-flow__minimap')).not.toBeNull();
    });
  });

  it('teaches what to do on a canvas with no step — S-62', async () => {
    canvas({
      graph: aGraph([aNode('$trigger', 'trigger'), aNode('$end', 'end', { x: 0, y: 100 })], []),
      emptyHint: 'Drag an action here',
    });
    expect(await screen.findByText('Drag an action here')).toBeVisible();
  });

  it('opens the legend over the canvas from a button — D-15', async () => {
    render(<FlowLegend floating />);
    const user = userEvent.setup();
    await user.click(screen.getByText(t('workflowFlow.legend.title')));
    expect(screen.getByRole('list', { name: t('workflowFlow.legend.kinds') })).toBeVisible();
  });
});

describe('the canvas of a flow — plan 36, B-09', () => {
  it('draws each kind of node with its shape, icon and word, and the errors of a step — S-35', async () => {
    canvas();

    await screen.findByRole('region', { name: 'Flow of review' });
    await waitFor(() => {
      expect(nodeOf('review')).not.toBeNull();
    });
    expect(nodeOf('review')).toHaveAttribute('data-kind', 'session');
    expect(nodeOf('$trigger')).toHaveAccessibleName(
      t('workflowFlow.node.label', {
        name: t('workflowFlow.kind.trigger'),
        kind: t('workflowFlow.kind.trigger'),
        state: '',
      }),
    );
    expect(nodeOf('$missing:gone')).toHaveAttribute('data-kind', 'missing');
    expect(nodeOf('send-back')).toHaveTextContent(t('workflowFlow.node.errors', { count: 1 }));
    expect(nodeOf('$end')).toHaveTextContent(t('workflowFlow.kind.end'));
  });

  it('labels a branch by its condition, the otherwise and a loop by their words — S-36', async () => {
    canvas();

    await waitFor(() => {
      expect(document.querySelector('[data-edge="review>notify-ok:branch"]')).not.toBeNull();
    });
    expect(document.querySelector('[data-edge="review>notify-ok:branch"]')).toHaveTextContent(
      'steps.review.output.verdict = approved',
    );
    expect(document.querySelector('[data-edge="review>send-back:else"]')).toHaveTextContent(
      t('workflowFlow.edge.else'),
    );
    expect(document.querySelector('[data-edge="send-back>review:loopBack"]')).toHaveTextContent(
      `${t('workflowFlow.edge.loopBack')} ×3`,
    );
  });

  it('moves with the arrows, opens with Enter and leaves with Esc — S-38', async () => {
    const { onSelect, onOpen, user } = canvas({ selected: 'review' });
    await waitFor(() => {
      expect(nodeOf('review')).toHaveAttribute('tabindex', '0');
    });
    expect(nodeOf('$trigger')).toHaveAttribute('tabindex', '-1');

    await user.tab();
    expect(nodeOf('review')).toHaveFocus();
    await user.keyboard('{ArrowUp}');
    expect(onSelect).toHaveBeenLastCalledWith('$trigger');
    expect(nodeOf('$trigger')).toHaveFocus();
    await user.keyboard('{ArrowDown}{Enter}');
    expect(onOpen).toHaveBeenCalledWith('review');
    await user.keyboard('{ArrowLeft}');
    await user.keyboard('{Escape}');
    expect(onSelect).toHaveBeenLastCalledWith(null);
    expect(document.body).toHaveFocus();
  });

  it('reaches the first node by Tab when none is chosen, and goes nowhere past the last — S-38', async () => {
    const { onSelect, user } = canvas();
    await waitFor(() => {
      expect(nodeOf('$trigger')).toHaveAttribute('tabindex', '0');
    });
    await user.tab();
    expect(nodeOf('$trigger')).toHaveFocus();
    await user.keyboard('{ArrowUp}{a}');
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('closes a group with Enter — S-41', async () => {
    const { onToggleGroup, onOpen, user } = canvas({ selected: 'each' });
    await waitFor(() => {
      expect(nodeOf('each')).toHaveAttribute('tabindex', '0');
    });
    await user.tab();
    await user.keyboard('{Enter}');
    expect(onToggleGroup).toHaveBeenCalledWith('each');
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('shows a closed group with how many steps it holds, and hides its steps — S-41', async () => {
    canvas({ closedByPerson: new Set(['each']) });

    await waitFor(() => {
      expect(nodeOf('each')).toHaveTextContent(t('workflowFlow.node.steps', { count: 1 }));
    });
    expect(nodeOf('inner')).toBeNull();
  });

  it('moves the focus to a node chosen elsewhere while the canvas has it — S-39', async () => {
    const props = {
      graph: reviewGraph(),
      label: 'Flow of review',
      onSelect: vi.fn(),
    };
    const view = render(
      <div style={{ width: 800, height: 600 }}>
        <FlowCanvas {...props} selected="review" />
      </div>,
    );
    await waitFor(() => {
      expect(nodeOf('review')).not.toBeNull();
    });
    (nodeOf('review') as HTMLElement).focus();
    view.rerender(
      <div style={{ width: 800, height: 600 }}>
        <FlowCanvas {...props} selected="send-back" />
      </div>,
    );
    await waitFor(() => {
      expect(nodeOf('send-back')).toHaveFocus();
    });
    (nodeOf('send-back') as HTMLElement).blur();
    view.rerender(
      <div style={{ width: 800, height: 600 }}>
        <FlowCanvas {...props} selected="review" />
      </div>,
    );
    expect(nodeOf('review')).not.toHaveFocus();
  });

  it('chooses nothing on a click on the empty canvas', async () => {
    const { onSelect } = canvas({ selected: 'review' });
    await waitFor(() => {
      expect(document.querySelector('.react-flow__pane')).not.toBeNull();
    });
    // A click only: a pointer pressed on the pane starts a pan, which needs a window jsdom lacks.
    fireEvent.click(document.querySelector('.react-flow__pane') as HTMLElement);
    expect(onSelect).toHaveBeenCalledWith(null);
  });

  it('selects a node by a click and opens it by a double click', async () => {
    const { onSelect, onOpen, onToggleGroup, user } = canvas();
    await waitFor(() => {
      expect(nodeOf('notify-ok')).not.toBeNull();
    });

    await user.click(nodeOf('notify-ok') as HTMLElement);
    expect(onSelect).toHaveBeenCalledWith('notify-ok');
    await user.dblClick(nodeOf('notify-ok') as HTMLElement);
    expect(onOpen).toHaveBeenCalledWith('notify-ok');
    await user.dblClick(nodeOf('each') as HTMLElement);
    expect(onToggleGroup).toHaveBeenCalledWith('each');
  });

  it('draws a run: the state of each node as colour, icon and word, the edges walked, "is here" — D-15', async () => {
    canvas({
      states: new Map([
        ['review', { state: 'failed', visits: 2 }],
        ['$trigger', { state: 'done', visits: 1 }],
        ['send-back', { state: 'running', visits: 1 }],
      ]),
      walked: new Map([['$trigger>review:next', 1]]),
      current: 'send-back',
      highlighted: new Set(['review']),
    });

    await waitFor(() => {
      expect(nodeOf('review')).toHaveAttribute('data-state', 'failed');
    });
    expect(nodeOf('review')).toHaveTextContent(`${t('workflowFlow.state.failed')}×2`);
    expect(nodeOf('review')).toHaveAccessibleName(
      t('workflowFlow.node.labelState', {
        name: 'review',
        kind: t('workflowFlow.kind.session'),
        state: t('workflowFlow.state.failed'),
      }),
    );
    expect(nodeOf('send-back')).toHaveAttribute('aria-current', 'step');
    expect(nodeOf('send-back')).toHaveTextContent(t('workflowFlow.node.here'));
    expect(nodeOf('send-back')?.className).toContain('motion-safe:animate-pulse');
    expect(document.querySelector('[data-edge="$trigger>review:next"]')).toHaveTextContent(
      t('workflowFlow.edge.walked', { count: 1 }),
    );
  });

  it('marks a failure the test made, and how often each step fails, in the colour of its band — plan 42, S-72, S-99', async () => {
    canvas({
      simulated: new Set(['review']),
      failures: new Map([
        ['send-back', { band: 'high', text: '60 % · 2.0 s', tip: 'Last failure: timeout' }],
      ]),
    });

    await waitFor(() => {
      expect(nodeOf('review')).not.toBeNull();
    });
    expect(nodeOf('review')).toHaveTextContent(t('workflowFlow.node.simulated'));
    expect(nodeOf('review')?.querySelector('[data-simulated]')).not.toBeNull();
    const badge = nodeOf('send-back')?.querySelector('[data-band]');
    expect(badge).toHaveAttribute('data-band', 'high');
    expect(badge).toHaveTextContent('60 % · 2.0 s');
    expect(badge).toHaveAttribute('title', 'Last failure: timeout');
    expect(badge?.className).toContain('border-destructive');
  });

  it('says the canvas did not load, and trying again loads it — S-07', async () => {
    const DRAWN = 'drawn';
    const Canvas = () => <p>{DRAWN}</p>;
    const loader = vi.fn().mockRejectedValueOnce(new Error('chunk')).mockResolvedValueOnce(Canvas);
    setCanvasLoader(loader);
    const { user } = canvas();

    expect(await screen.findByRole('alert')).toHaveTextContent(t('workflowFlow.canvas.loadFailed'));
    await user.click(screen.getByRole('button', { name: t('workflowFlow.canvas.retry') }));
    expect(await screen.findByText('drawn')).toBeVisible();
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('shows a word while the canvas comes', async () => {
    setCanvasLoader(() => new Promise(() => undefined));
    canvas();
    expect(await screen.findByRole('status')).toHaveTextContent(t('workflowFlow.canvas.loading'));
  });

  it('dims the drawing whose text does not read, and says nothing is drawn of an empty graph', async () => {
    canvas({ dimmed: true, graph: aGraph([], []) });

    expect(await screen.findByText(t('workflowFlow.canvas.empty'))).toBeVisible();
    expect(screen.getByRole('region', { name: 'Flow of review' }).className).toContain('grayscale');
  });
});

describe('the gestures that edit — plan 36, B-16, B-17', () => {
  it('hands a dragged node its place, rounded, and a link its two ends', () => {
    const onMoved = vi.fn();
    const onLinked = vi.fn();
    const { dragged, linked } = gestures({ onMoved, onLinked });
    dragged(
      new MouseEvent('mouseup') as unknown as Parameters<typeof dragged>[0],
      { id: 'review', position: { x: 10.4, y: 20.6 } } as Parameters<typeof dragged>[1],
      [],
    );
    linked({ source: 'review', target: 'tell', sourceHandle: null, targetHandle: null });
    expect(onMoved).toHaveBeenCalledWith('review', 10, 21);
    expect(onLinked).toHaveBeenCalledWith('review', 'tell');
    const quiet = gestures({});
    expect(() => {
      quiet.linked({ source: 'a', target: 'b', sourceHandle: null, targetHandle: null });
    }).not.toThrow();
  });

  it('takes a drop from the moment it is on screen, never a moment later — plan 40, S-113', async () => {
    let taken: boolean | null = null;
    // What sees the canvas the instant it enters the page, before anything else has run.
    const seen = new MutationObserver(() => {
      const region = screen.queryByRole('region', { name: 'Flow of review' });
      if (region !== null && taken === null) {
        const over = new Event('dragover', { bubbles: true, cancelable: true });
        Object.assign(over, { dataTransfer: { types: [ACTION_DRAG] } });
        region.dispatchEvent(over);
        taken = over.defaultPrevented;
      }
    });
    // The chunk of the canvas comes after the page, outside of any act — as in a browser.
    const { default: Canvas } =
      await import('@/features/workflow-flow/components/WorkflowGraphView');
    let arrive: () => void = () => undefined;
    setCanvasLoader(
      () =>
        new Promise((resolve) => {
          arrive = () => {
            resolve(Canvas);
          };
        }),
    );
    canvas({ onDropAction: vi.fn() });
    seen.observe(document.body, { childList: true, subtree: true });
    arrive();

    await waitFor(() => {
      expect(taken).not.toBeNull();
    });
    seen.disconnect();
    expect(taken).toBe(true);
  });

  it('adds the action of the palette dropped on it, and lets any other drag pass', async () => {
    const onDropAction = vi.fn();
    canvas({ onDropAction, onMoved: vi.fn(), onLinked: vi.fn() });
    const canvasElement = await screen.findByRole('region', { name: 'Flow of review' });
    const carrying = (action: string) => ({
      types: action === '' ? [] : [ACTION_DRAG],
      getData: (type: string) => (type === ACTION_DRAG ? action : ''),
    });
    const over = new Event('dragover', { bubbles: true, cancelable: true });
    Object.assign(over, { dataTransfer: carrying('notify') });
    canvasElement.dispatchEvent(over);
    expect(over.defaultPrevented).toBe(true);
    const other = new Event('dragover', { bubbles: true, cancelable: true });
    Object.assign(other, { dataTransfer: carrying('') });
    canvasElement.dispatchEvent(other);
    expect(other.defaultPrevented).toBe(false);

    for (const action of ['notify', '']) {
      const drop = new Event('drop', { bubbles: true, cancelable: true });
      Object.assign(drop, { dataTransfer: carrying(action) });
      canvasElement.dispatchEvent(drop);
    }
    expect(onDropAction).toHaveBeenCalledTimes(1);
    expect(onDropAction).toHaveBeenCalledWith('notify');
  });
});

describe('the words of an edge and a node — plan 36, B-09', () => {
  it('says the reason of a failure, a loop without a ceiling, and the otherwise', () => {
    expect(edgeText(anEdge('a', '$fail', 'next', { reason: 'no budget' }), 'next')).toBe(
      'no budget',
    );
    expect(edgeText(anEdge('a', 'a', 'loopBack'), 'back')).toBe('back');
    expect(edgeText(anEdge('a', 'b', 'error'), 'on error')).toBe('on error');
  });

  it('marks a step no run reaches, a group open as a frame, and the visits of a step', async () => {
    canvas({
      graph: aGraph(
        [
          aNode('lost', 'notify', { x: 0, y: 0 }, { unreachable: true }),
          aNode('box', 'group', { x: 0, y: 200 }, { params: {} }),
        ],
        [],
        { groups: [{ id: 'box', children: [], collapsed: false }] },
      ),
      states: new Map([['lost', { state: 'done', visits: 3 }]]),
    });

    await waitFor(() => {
      expect(nodeOf('lost')).toHaveTextContent(t('workflowFlow.node.unreachable'));
    });
    expect(nodeOf('lost')).toHaveTextContent('×3');
    expect(nodeOf('box')?.className).toContain('flex-col');
  });

  it('forgets the canvas a screen that left was waiting for', async () => {
    let resolve: (component: () => React.JSX.Element) => void = () => undefined;
    setCanvasLoader(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    const { unmount } = render(
      <FlowCanvas graph={reviewGraph()} label="gone" selected={null} onSelect={vi.fn()} />,
    );
    unmount();
    const LATE = 'late';
    resolve(() => <p>{LATE}</p>);
    await Promise.resolve();
    expect(screen.queryByText('late')).toBeNull();
  });
});

describe('a canvas that fails after its screen left', () => {
  it('says nothing to a screen that is gone', async () => {
    let fail: (error: Error) => void = () => undefined;
    setCanvasLoader(
      () =>
        new Promise((_, reject) => {
          fail = reject;
        }),
    );
    const { unmount } = render(
      <FlowCanvas graph={reviewGraph()} label="gone" selected={null} onSelect={vi.fn()} />,
    );
    unmount();
    fail(new Error('chunk'));
    await Promise.resolve();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('the list of steps and the legend — plan 36, B-09', () => {
  it('has one item per node, in order, with its kind and errors, and chooses on click — S-39', async () => {
    const onSelect = vi.fn();
    render(
      <FlowStepList
        graph={reviewGraph()}
        label="Steps"
        selected="review"
        onSelect={onSelect}
        states={new Map([['review', { state: 'done', visits: 1 }]])}
      />,
    );
    expect(
      within(screen.getByRole('list', { name: 'Steps' }))
        .getByText('inner')
        .closest('li'),
    ).toHaveStyle({
      paddingInlineStart: '12px',
    });
    const list = screen.getByRole('list', { name: 'Steps' });
    const items = within(list).getAllByRole('button');

    expect(items.map((item) => item.getAttribute('data-step'))).toEqual(
      reviewGraph().nodes.map((node) => node.id),
    );
    expect(items[1]).toHaveAttribute('aria-current', 'true');
    expect(items[1]).toHaveTextContent(t('workflowFlow.state.done'));
    expect(items[3]).toHaveTextContent(t('workflowFlow.node.errors', { count: 1 }));
    await userEvent.setup().click(items[2] as HTMLElement);
    expect(onSelect).toHaveBeenCalledWith('notify-ok');
  });

  it('explains each kind, each link and — in a run — each state — S-36', async () => {
    const { container } = render(<FlowLegend withStates />);
    await userEvent.setup().click(screen.getByText(t('workflowFlow.legend.title')));

    expect(screen.getByRole('list', { name: t('workflowFlow.legend.edges') })).toHaveTextContent(
      t('workflowFlow.legend.loopBack'),
    );
    expect(screen.getByRole('list', { name: t('workflowFlow.legend.states') })).toHaveTextContent(
      t('workflowFlow.state.notRun'),
    );
    expect(await axe(container)).toHaveNoViolations();
  });

  it('has no violation of the axe — S-40', async () => {
    const { container } = render(
      <FlowStepList
        graph={aGraph([aNode('a', 'notify')], [])}
        label="Steps"
        selected={null}
        onSelect={vi.fn()}
      />,
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
