import { describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { WorkflowIssue } from '@remote-claude/contracts';

import { ProblemsPanel } from '@/features/workflow-editor/components/ProblemsPanel';
import type { ProblemsPanelProps } from '@/features/workflow-editor/components/ProblemsPanel';
import { render, translator } from '../../../support/render';
import { anAction } from '../../../support/workflow-editor';
import { aGraph, aNode } from '../../../support/workflow-graph';

const t = translator('en');

const MISSING: WorkflowIssue = {
  path: 'steps.ask',
  line: 5,
  column: 5,
  messageKey: 'workflow.error.missingField',
  params: { field: 'title' },
  fix: { kind: 'addField', path: 'steps.ask', field: 'title', value: '"Decide"' },
};
const UNREACHABLE: WorkflowIssue = {
  path: 'steps.ask',
  line: 4,
  column: 3,
  messageKey: 'workflow.error.unreachable',
  params: {},
};
const TOP: WorkflowIssue = {
  path: 'limits',
  line: null,
  column: null,
  messageKey: 'workflow.error.invalidShape',
  params: {},
};
const STRANGE: WorkflowIssue = {
  ...UNREACHABLE,
  line: 6,
  fix: { kind: 'guess', path: 'steps.ask', field: 'x', value: null } as never,
};

const TITLE = {
  ...anAction('x').fields[0]!,
  name: 'title',
  labelKey: 'workflowField.title.label',
  helpKey: 'workflowField.title.help',
  children: [],
  item: null,
  entry: null,
  discriminator: null,
};
const ACTIONS = [
  anAction('decision.request', {
    node: 'human',
    fields: [TITLE],
    starter: 'title: "Decide how to go on"',
  }),
];
const GRAPH = aGraph([aNode('ask', 'human', { x: 0, y: 0 }, { action: 'decision.request' })], []);

function panel(more: Partial<ProblemsPanelProps> = {}) {
  const handlers = {
    onToggle: vi.fn(),
    onGo: vi.fn(),
    onFix: vi.fn(),
    onFixAll: vi.fn(),
    onAsk: vi.fn(),
  };
  render(
    <ProblemsPanel
      errors={[UNREACHABLE, MISSING, TOP]}
      graph={GRAPH}
      actions={ACTIONS}
      open
      {...handlers}
      {...more}
    />,
  );
  return { ...handlers, user: userEvent.setup() };
}

describe('the problems of the text — plan 39, B-15', () => {
  it('says the line, the step, the field and the message, and the help of a field of the catalogue — S-71', () => {
    panel();
    const list = screen.getByRole('region', { name: t('workflowEditor.problems.title') });
    expect(list).toHaveTextContent(t('workflowEditor.problems.heading', { count: 3 }));
    const [, missing] = within(list).getAllByRole('listitem');
    expect(missing).toHaveTextContent(t('workflowEditor.problems.line', { line: 5 }));
    expect(missing).toHaveTextContent(t('workflowEditor.problems.step', { step: 'ask' }));
    expect(missing).toHaveTextContent('title');
    expect(missing).toHaveTextContent(t('workflow.error.missingField', { field: 'title' }));
    expect(missing).toHaveTextContent(t('workflowField.title.help'));
    expect(missing).toHaveTextContent('Example: Decide how to go on');
  });

  it('goes to a problem on a click — S-72', async () => {
    const { onGo, user } = panel();
    await user.click(
      screen.getByRole('button', { name: new RegExp(t('workflow.error.unreachable')) }),
    );
    expect(onGo).toHaveBeenCalledWith(UNREACHABLE);
  });

  it('corrects one problem, and all at once — S-73, S-74', async () => {
    const { onFix, onFixAll, user } = panel();
    await user.click(screen.getByRole('button', { name: t('workflowEditor.problems.fix') }));
    expect(onFix).toHaveBeenCalledWith(MISSING);
    await user.click(
      screen.getByRole('button', { name: t('workflowEditor.problems.fixAll', { count: 1 }) }),
    );
    expect(onFixAll).toHaveBeenCalledOnce();
  });

  it('offers no correction where none is certain, nor for a kind it does not know — S-76, S-08', () => {
    panel({ errors: [UNREACHABLE, TOP, STRANGE] });
    expect(screen.queryByRole('button', { name: t('workflowEditor.problems.fix') })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Fix all/ })).toBeNull();
  });

  it('hands the problems to the assistant, and folds — S-78', async () => {
    const { onAsk, onToggle, user } = panel();
    await user.click(screen.getByRole('button', { name: t('workflowEditor.problems.ask') }));
    expect(onAsk).toHaveBeenCalledOnce();
    await user.click(screen.getByRole('button', { name: t('workflowEditor.problems.fold') }));
    expect(onToggle).toHaveBeenCalledOnce();
  });

  it('keeps the corrections off while the text is not ready', () => {
    panel({ ready: false });
    expect(screen.getByRole('button', { name: t('workflowEditor.problems.fix') })).toBeDisabled();
    expect(
      screen.getByRole('button', { name: t('workflowEditor.problems.fixAll', { count: 1 }) }),
    ).toBeDisabled();
  });

  it('keeps only its heading folded, and shows nothing without problems', () => {
    panel({ open: false });
    expect(screen.queryByRole('listitem')).toBeNull();
    expect(screen.getByText(t('workflowEditor.problems.heading', { count: 3 }))).toBeVisible();
  });
});

describe('the problems panel empty', () => {
  it('draws nothing', () => {
    const { container } = render(
      <ProblemsPanel
        errors={[]}
        graph={GRAPH}
        actions={ACTIONS}
        open
        onToggle={vi.fn()}
        onGo={vi.fn()}
        onFix={vi.fn()}
        onFixAll={vi.fn()}
        onAsk={vi.fn()}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
