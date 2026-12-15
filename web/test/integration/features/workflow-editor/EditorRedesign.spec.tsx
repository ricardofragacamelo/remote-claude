import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { WorkflowIssue } from '@remote-claude/contracts';

import { setCanvasLoader } from '@/features/workflow-flow';
import type { WorkflowGraphViewProps } from '@/features/workflow-flow';
import { WorkflowEditor } from '@/features/workflow-editor';
import {
  forgetWorkflowModels,
  textOfWorkflow,
} from '@/features/workflow-editor/lib/workflow-models';
import { readVisitor, writeVisitor } from '@/shared/lib/visitor-storage';
import { render, translator } from '../../../support/render';
import { aDetail, aVersion } from '../../../support/workflow-definitions';
import { aValidation, anAction, anEditorBackend } from '../../../support/workflow-editor';
import { aGraph, aNode } from '../../../support/workflow-graph';

const t = translator('en');

const TEXT = [
  '# kept by the fixes',
  'format: remote-claude/workflow@1',
  'name: review',
  'trigger: { on: manual }',
  'steps:',
  '  tell:',
  '    action: notify',
  '    colour: red',
  '',
].join('\n');

const MISSING: WorkflowIssue = {
  path: 'steps.tell',
  line: 6,
  column: 3,
  messageKey: 'workflow.error.missingField',
  params: { field: 'message' },
  fix: { kind: 'addField', path: 'steps.tell', field: 'message', value: '"Hello"' },
};
const UNKNOWN: WorkflowIssue = {
  path: 'steps.tell.colour',
  line: 8,
  column: 5,
  messageKey: 'workflow.error.unknownField',
  params: { field: 'colour' },
  fix: { kind: 'removeField', path: 'steps.tell', field: 'colour', value: null },
};
const GONE: WorkflowIssue = {
  ...MISSING,
  line: 7,
  fix: { kind: 'addField', path: 'steps.nowhere', field: 'message', value: '"x"' },
};

const GRAPH = aGraph(
  [aNode('tell', 'notify', { x: 0, y: 0 }, { action: 'notify', lines: { start: 6, end: 8 } })],
  [],
  { sketch: true },
);

function FakeCanvas(props: WorkflowGraphViewProps): React.JSX.Element {
  return (
    <div role="group" aria-label={props.label}>
      {props.graph.nodes.map((node) => (
        <button
          key={node.id}
          type="button"
          data-canvas-node={node.id}
          onClick={() => {
            props.onSelect(node.id);
          }}
        >
          {node.id}
        </button>
      ))}
    </div>
  );
}

afterEach(() => {
  forgetWorkflowModels();
  setCanvasLoader();
  vi.restoreAllMocks();
});

function open(errors: readonly WorkflowIssue[] = [MISSING, UNKNOWN]) {
  setCanvasLoader(() => Promise.resolve(FakeCanvas));
  const version = aVersion(3, TEXT);
  const backend = anEditorBackend({
    details: {
      'wf-1': aDetail(
        'wf-1',
        {
          ...version,
          graph: GRAPH,
          check: { ...version.check, valid: false, errors: [...errors] },
        },
        { name: 'review' },
      ),
    },
    actions: [anAction('notify', { node: 'notify', starter: 'message: "Something to tell."' })],
    validate: () => Promise.resolve(aValidation(GRAPH, { valid: false, errors: [...errors] })),
  });
  render(<WorkflowEditor workflowId="wf-1" onBack={vi.fn()} />);
  return { ...backend, user: userEvent.setup() };
}

const text = (): string => textOfWorkflow('wf-1') ?? '';
const problems = () => screen.findByRole('region', { name: t('workflowEditor.problems.title') });

describe('the problems corrected — plan 39, B-15', () => {
  it('corrects one problem as one edit, undone by the bar, the comment kept — S-73', async () => {
    const { user } = open();
    const list = await problems();
    const [missing] = within(list).getAllByRole('listitem');
    await user.click(
      within(missing as HTMLElement).getByRole('button', {
        name: t('workflowEditor.problems.fix'),
      }),
    );

    expect(text()).toContain('    message: Hello');
    expect(text()).toContain('# kept by the fixes');
    await user.click(screen.getByRole('button', { name: t('workflowEditor.top.undo') }));
    expect(text()).toBe(TEXT);
    await user.click(screen.getByRole('button', { name: t('workflowEditor.top.redo') }));
    expect(text()).toContain('    message: Hello');
  });

  it('corrects all at once, and one undo takes all back — S-74', async () => {
    const { user } = open();
    await problems();
    await user.click(
      screen.getByRole('button', { name: t('workflowEditor.problems.fixAll', { count: 2 }) }),
    );

    expect(text()).toContain('    message: Hello');
    expect(text()).not.toContain('colour');
    await user.click(screen.getByRole('button', { name: t('workflowEditor.top.undo') }));
    expect(text()).toBe(TEXT);
  });

  it('leaves the text alone when a correction no longer fits it — S-75', async () => {
    const { user } = open([GONE]);
    await problems();
    await user.click(screen.getByRole('button', { name: t('workflowEditor.problems.fix') }));
    expect(text()).toBe(TEXT);
  });

  it('opens the assistant with the problems handed over — S-78', async () => {
    const { user } = open();
    await problems();
    await user.click(screen.getByRole('button', { name: t('workflowEditor.problems.ask') }));
    expect(
      await screen.findByRole('region', { name: t('workflowEditor.builder.title') }),
    ).toBeVisible();
    expect(screen.getByRole('button', { name: t('workflowEditor.top.assistant') })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('opens the problems from the bar, and folds them — S-44', async () => {
    const { user } = open();
    await problems();
    await user.click(screen.getByRole('button', { name: t('workflowEditor.problems.fold') }));
    expect(within(await problems()).queryByRole('listitem')).toBeNull();
    await user.click(
      screen.getByRole('button', { name: t('workflowEditor.top.problems', { count: 2 }) }),
    );
    expect((await problems()).querySelectorAll('li')).toHaveLength(2);
    expect(await problems()).toHaveFocus();
  });
});

describe('the modes and the layout — plan 39, B-11', () => {
  it('keeps the text and the history across the modes, and draws the sketch with its note — S-50, S-63', async () => {
    const { user } = open();
    expect(await screen.findByText(t('workflowEditor.flow.sketch'))).toBeVisible();
    const palette = screen.getByRole('region', { name: t('workflowEditor.palette.title') });
    await user.click(within(palette).getByRole('button', { name: /^Send a notice/ }));
    expect(text()).toContain('  notify:\n    action: notify\n    message: Something to tell.');

    await user.click(screen.getByRole('button', { name: t('workflowEditor.top.modeText') }));
    expect(
      await screen.findByRole('textbox', { name: t('workflowEditor.text.label') }),
    ).toHaveValue(text());
    expect(screen.queryByRole('region', { name: t('workflowEditor.palette.title') })).toBeNull();
    await user.click(screen.getByRole('button', { name: t('workflowEditor.top.undo') }));
    expect(text()).toBe(TEXT);
    expect(readVisitor('workflowEditor.mode', (value) => value)).toBe('text');
  });

  it('shows a step in the text, its lines chosen — S-70', async () => {
    const { user } = open();
    await user.click(
      (await screen.findAllByRole('button', { name: 'tell' })).at(-1) as HTMLElement,
    );
    await user.click(screen.getByRole('button', { name: t('workflowEditor.node.showText') }));

    const area = (await screen.findByRole('textbox', {
      name: t('workflowEditor.text.label'),
    })) as HTMLTextAreaElement;
    await waitFor(() => {
      expect(area.selectionStart).toBe(TEXT.indexOf('  tell:'));
    });
  });

  it('opens as it was left — the mode and the panels — S-51', async () => {
    writeVisitor('workflowEditor.mode', 'text');
    writeVisitor('workflowEditor.panels', { palette: false, problems: true, assistant: true });
    open();
    expect(
      await screen.findByRole('textbox', { name: t('workflowEditor.text.label') }),
    ).toBeVisible();
    expect(screen.getByRole('region', { name: t('workflowEditor.builder.title') })).toBeVisible();
  });

  it('falls to the defaults for what it does not recognise — S-52', async () => {
    writeVisitor('workflowEditor.mode', 'sideways');
    writeVisitor('workflowEditor.panels', { palette: 'yes', assistant: 3 });
    writeVisitor('workflowEditor.arrangements', { design: 'wide', text: { text: 50, flow: 50 } });
    open();
    expect(
      await screen.findByRole('region', { name: t('workflowEditor.palette.title') }),
    ).toBeVisible();
    expect(screen.queryByRole('region', { name: t('workflowEditor.builder.title') })).toBeNull();
  });
});
