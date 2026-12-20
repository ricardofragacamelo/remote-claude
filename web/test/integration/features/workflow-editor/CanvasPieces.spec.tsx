import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { ActionPicker, InsertMenu } from '@/features/workflow-editor/components/ActionPicker';
import {
  ConfigurationPanel,
  lineOfTop,
} from '@/features/workflow-editor/components/ConfigurationPanel';
import { PatternList } from '@/features/workflow-editor/components/PatternList';
import { SelectionPanel } from '@/features/workflow-editor/components/SelectionPanel';
import { DropdownMenu } from '@/shared/components/ui/dropdown-menu';
import { render, translator } from '../../../support/render';
import { anAction } from '../../../support/workflow-editor';

const t = translator('en');

afterEach(() => {
  vi.restoreAllMocks();
});

const ACTIONS = [
  anAction('notify', { node: 'notify' }),
  // A kind this client does not draw yet: the plain step's icon.
  anAction('brand.new', { node: 'somethingElse' }),
  anAction('verify', { node: 'check' }),
  anAction('webhook.call', { node: 'notify', available: false, plan: 37 }),
];

function picker() {
  const onPick = vi.fn();
  render(
    <DropdownMenu open>
      <ActionPicker actions={ACTIONS} onPick={onPick} />
    </DropdownMenu>,
  );
  return { onPick, user: userEvent.setup() };
}

describe('the list of actions of the "+" — plan 40, B-07', () => {
  it('lists what this installation runs, and finds by the words of an action', async () => {
    const { user, onPick } = picker();
    expect(screen.getAllByRole('menuitem')).toHaveLength(3);

    const search = screen.getByRole('searchbox', { name: t('workflowEditor.picker.search') });
    await user.type(search, 'verif');
    expect(screen.getAllByRole('menuitem')).toHaveLength(1);
    await user.click(screen.getByRole('menuitem'));
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ action: 'verify' }));
  });

  it('says it found nothing, and lets the arrow and Esc reach the menu', async () => {
    const { user } = picker();
    const search = screen.getByRole('searchbox', { name: t('workflowEditor.picker.search') });
    await user.type(search, 'nothing at all');
    expect(screen.getByText(t('workflowEditor.palette.nothing'))).toBeInTheDocument();
    fireEvent.keyDown(search, { key: 'ArrowDown' });
    fireEvent.keyDown(search, { key: 'Escape' });
  });
});

describe('where the list of the "+" opens — plan 42, F5', () => {
  it('stands on the whole box of the "+", so a list turned upward never covers it', () => {
    render(
      <InsertMenu
        at={{ x: 40, y: 120, height: 20 }}
        actions={ACTIONS}
        onPick={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    const anchor = document.querySelector<HTMLElement>('span.fixed[aria-hidden]');
    expect(anchor?.style.top).toBe('100px');
    expect(anchor?.style.height).toBe('20px');
  });

  it('stands on a point when it is given no height', () => {
    render(
      <InsertMenu at={{ x: 40, y: 120 }} actions={ACTIONS} onPick={vi.fn()} onClose={vi.fn()} />,
    );
    const anchor = document.querySelector<HTMLElement>('span.fixed[aria-hidden]');
    expect(anchor?.style.top).toBe('120px');
    expect(anchor?.style.height).toBe('1px');
  });
});

describe('the tab of the patterns — plan 40, B-13', () => {
  it('says it is loading, and that it failed', () => {
    const { rerender } = render(
      <PatternList patterns={undefined} failed={false} ready onInsert={vi.fn()} />,
    );
    expect(screen.getByText(t('workflowEditor.palette.loading'))).toBeInTheDocument();
    rerender(<PatternList patterns={undefined} failed ready onInsert={vi.fn()} />);
    expect(screen.getByRole('alert')).toHaveTextContent(t('workflowEditor.palette.patternsFailed'));
  });

  it('draws a pattern of a category it does not know as the control ones, off until the text is ready', () => {
    render(
      <PatternList
        patterns={[
          {
            id: 'decideAndTell',
            category: 'somethingNew',
            titleKey: 'workflowPattern.decideAndTell.title',
            descriptionKey: 'workflowPattern.decideAndTell.description',
            yaml: 'tell: { action: notify, message: m }',
          },
        ]}
        failed={false}
        ready={false}
        onInsert={vi.fn()}
      />,
    );
    expect(
      screen.getByRole('button', { name: new RegExp(t('workflowPattern.decideAndTell.title')) }),
    ).toBeDisabled();
  });
});

describe('the steps chosen together — plan 40, B-09', () => {
  it('counts them and does it to all, wrapping only a run', async () => {
    const onRemove = vi.fn();
    const onWrap = vi.fn();
    render(<SelectionPanel steps={['a', 'b']} run ready onRemove={onRemove} onWrap={onWrap} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: t('workflowEditor.selection.wrapEach') }));
    expect(onWrap).toHaveBeenCalledWith('foreach');
    await user.click(
      screen.getByRole('button', { name: t('workflowEditor.selection.remove', { count: 2 }) }),
    );
    expect(onRemove).toHaveBeenCalled();
  });
});

describe('the form of the top of the text — plan 40, B-14', () => {
  const field = (name: string, type: 'text' | 'object' = 'text') => ({
    name,
    type,
    required: false,
    options: [],
    max: null,
    capability: null,
    labelKey: `workflowField.${name}.label`,
    helpKey: `workflowField.${name}.help`,
    children: [],
    item: null,
    entry: null,
    discriminator: null,
  });

  it('puts a field no section names under "Other", and corrects a problem of its own', async () => {
    const onFix = vi.fn();
    const issue = {
      path: 'brandNew',
      line: 3,
      column: 1,
      messageKey: 'workflow.error.unknownField',
      params: { field: 'brandNew' },
      fix: { kind: 'removeField' as const, path: '', field: 'brandNew', value: null },
    };
    render(
      <ConfigurationPanel
        fields={[field('name'), field('brandNew')]}
        text="name: x\nbrandNew: 1\n"
        errors={[issue]}
        onChange={vi.fn()}
        onShowText={vi.fn()}
        onFix={onFix}
      />,
    );
    const other = screen.getByRole('region', { name: t('workflowEditor.config.other') });
    await userEvent
      .setup()
      .click(within(other).getByRole('button', { name: t('workflowEditor.problems.fix') }));
    expect(onFix).toHaveBeenCalledWith(issue);
  });

  it('draws empty values for a text that does not read, and finds the line of a field', () => {
    render(
      <ConfigurationPanel
        fields={[field('name')]}
        text={'name: [unclosed'}
        errors={[]}
        onChange={vi.fn()}
        onShowText={vi.fn()}
        onFix={vi.fn()}
      />,
    );
    expect(screen.getByRole('textbox')).toHaveValue('');
    expect(lineOfTop('a: 1\nname: x\n', 'name')).toBe(2);
    expect(lineOfTop('a: 1\n', 'name')).toBe(1);
  });

  it('says a problem with no certain correction without the button', () => {
    render(
      <ConfigurationPanel
        fields={[field('name'), field('inputs', 'object')]}
        text={'name: x\ninputs: { topic: { type: text, label: Topic } }\n'}
        errors={[
          {
            path: 'name',
            line: 1,
            column: 1,
            messageKey: 'workflow.error.invalidType',
            params: {},
          },
        ]}
        onChange={vi.fn()}
        onShowText={vi.fn()}
        onFix={vi.fn()}
      />,
    );
    const general = screen.getByRole('region', { name: t('workflowEditor.config.general') });
    expect(within(general).getByRole('alert')).toBeInTheDocument();
    expect(
      within(general).queryByRole('button', { name: t('workflowEditor.problems.fix') }),
    ).toBeNull();
    expect(
      screen.getByRole('region', { name: t('workflowEditor.config.inputs') }),
    ).toBeInTheDocument();
  });

  it('writes a structure as its YAML: nothing when left as it was, out when emptied — D-20', () => {
    const onChange = vi.fn();
    render(
      <ConfigurationPanel
        fields={[field('limits', 'object')]}
        text={'name: x\nlimits: { maxDepth: 2 }\n'}
        errors={[]}
        onChange={onChange}
        onShowText={vi.fn()}
        onFix={vi.fn()}
      />,
    );
    const box = screen.getByRole('textbox', {
      name: t('workflowEditor.field.textOf', { field: t('workflowField.limits.label') }),
    });
    const apply = screen.getByRole('button', { name: t('workflowEditor.field.applyText') });
    expect(box).toHaveValue('maxDepth: 2');
    // Left as it was, there is nothing to apply — and leaving the box writes nothing.
    fireEvent.blur(box);
    expect(apply).toBeDisabled();
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.change(box, { target: { value: '   ' } });
    fireEvent.click(apply);
    expect(onChange).toHaveBeenCalledWith('limits', undefined);
  });
});
