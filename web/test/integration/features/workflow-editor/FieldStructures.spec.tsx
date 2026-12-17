import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { render, translator } from '../../../support/render';
import { FieldHarness, aField, aFieldContext, changes } from '../../../support/workflow-fields';

const t = translator('en');
const label = (name: string): string => t(`workflowField.${name}.label`);
const textOf = (name: string) =>
  screen.getByRole('textbox', { name: t('workflowEditor.field.textOf', { field: label(name) }) });
const apply = () => screen.getByRole('button', { name: t('workflowEditor.field.applyText') });

describe('an object — plan 42, B-02', () => {
  const limits = aField('limits', 'object', {
    children: [aField('maxSessions', 'number'), aField('maxCostUsd', 'number')],
  });

  it('draws one field for each of its own, and writes the object back', async () => {
    const user = userEvent.setup();
    const onChange = changes();
    render(<FieldHarness field={limits} initial={{ maxSessions: 2 }} onChange={onChange} />);
    const sessions = screen.getByRole('textbox', { name: label('maxSessions') });
    expect(sessions).toHaveValue('2');
    await user.type(screen.getByRole('textbox', { name: label('maxCostUsd') }), '5');
    await user.tab();
    expect(onChange).toHaveBeenLastCalledWith({ maxSessions: 2, maxCostUsd: 5 });
  });

  it('takes a field out, and the whole object when nothing is left', async () => {
    const user = userEvent.setup();
    const onChange = changes();
    render(<FieldHarness field={limits} initial={{ maxSessions: 2 }} onChange={onChange} />);
    await user.clear(screen.getByRole('textbox', { name: label('maxSessions') }));
    await user.tab();
    expect(onChange).toHaveBeenLastCalledWith(undefined);
  });

  it('reads a value that is not an object as an empty one', () => {
    render(<FieldHarness field={limits} initial="nonsense" onChange={changes()} />);
    expect(screen.getByRole('textbox', { name: label('maxSessions') })).toHaveValue('');
  });

  it('edits the object as text and back to the controls — S-69', async () => {
    const user = userEvent.setup();
    const onChange = changes();
    render(<FieldHarness field={limits} initial={{ maxSessions: 2 }} onChange={onChange} />);
    const toggle = screen.getByRole('button', { name: t('workflowEditor.field.editText') });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await user.click(toggle);
    expect(textOf('limits')).toHaveValue('maxSessions: 2');
    expect(apply()).toBeDisabled();

    fireEvent.change(textOf('limits'), { target: { value: 'maxSessions: [' } });
    expect(
      screen.getByText(t('workflowEditor.field.yamlInvalidAt', { line: 1 })),
    ).toBeInTheDocument();
    expect(apply()).toBeDisabled();

    fireEvent.change(textOf('limits'), { target: { value: '*nowhere' } });
    expect(screen.getByText(t('workflowEditor.field.yamlInvalid'))).toBeInTheDocument();

    fireEvent.change(textOf('limits'), { target: { value: 'maxSessions: 4' } });
    await user.click(apply());
    expect(onChange).toHaveBeenLastCalledWith({ maxSessions: 4 });

    const back = screen.getByRole('button', { name: t('workflowEditor.field.editVisual') });
    expect(back).toHaveAttribute('aria-pressed', 'true');
    await user.click(back);
    expect(screen.getByRole('textbox', { name: label('maxSessions') })).toHaveValue('4');
  });

  it('says the problems inside a structure edited as text, and only its own drawn', async () => {
    const user = userEvent.setup();
    const issuesAt = vi.fn((path: string, deep: boolean) =>
      deep ? [`inside ${path}`] : path === 'limits' ? [] : [],
    );
    render(
      <FieldHarness
        field={limits}
        initial={{}}
        context={aFieldContext({ issuesAt })}
        onChange={changes()}
      />,
    );
    expect(screen.queryByText('inside limits')).toBeNull();
    await user.click(screen.getByRole('button', { name: t('workflowEditor.field.editText') }));
    expect(screen.getByRole('alert')).toHaveTextContent('inside limits');
  });
});

describe('a leaf that holds what its control cannot draw', () => {
  it('opens a structure written in a leaf as text, saying why', () => {
    render(
      <FieldHarness field={aField('title', 'text')} initial={{ a: 1 }} onChange={changes()} />,
    );
    expect(textOf('title')).toHaveValue('a: 1');
    expect(screen.getByText(t('workflowEditor.field.textOnly'))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('workflowEditor.field.editVisual') })).toBeNull();
  });

  it('edits a kind of field with no control as text', async () => {
    const user = userEvent.setup();
    const onChange = changes();
    render(<FieldHarness field={aField('output', 'output')} onChange={onChange} />);
    fireEvent.change(textOf('output'), { target: { value: 'kind: note' } });
    await user.click(apply());
    expect(onChange).toHaveBeenLastCalledWith({ kind: 'note' });
  });

  it('follows a value changed elsewhere in the text', () => {
    const field = aField('output', 'output');
    const { rerender } = render(
      <FieldHarness key="a" field={field} initial={{ kind: 'a' }} onChange={changes()} />,
    );
    expect(textOf('output')).toHaveValue('kind: a');
    rerender(<FieldHarness key="b" field={field} initial={{ kind: 'b' }} onChange={changes()} />);
    expect(textOf('output')).toHaveValue('kind: b');
  });
});

describe('one of several shapes — plan 42, B-02', () => {
  const where = aField('where', 'text');
  const trigger = aField('trigger', 'union', {
    discriminator: 'on',
    children: [
      aField('manual', 'object', { options: ['manual'] }),
      aField('schedule', 'object', {
        options: ['schedule'],
        children: [aField('cron', 'text'), where],
      }),
      aField('files', 'object', {
        options: ['files.changed'],
        children: [aField('debounce', 'text'), where],
      }),
    ],
  });
  const kind = () => screen.getByRole('combobox', { name: t('workflowEditor.field.kind') });

  it('chooses the kind, with what it does, and draws its fields', async () => {
    const user = userEvent.setup();
    const onChange = changes();
    render(<FieldHarness field={trigger} onChange={onChange} />);
    expect(kind()).toHaveValue('');
    expect(
      within(kind())
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual([
      t('workflowEditor.field.notChosen'),
      t('workflowOption.triggerManual.label'),
      t('workflowOption.triggerSchedule.label'),
      t('workflowOption.triggerFilesChanged.label'),
    ]);
    await user.selectOptions(kind(), 'manual');
    expect(onChange).toHaveBeenLastCalledWith({ on: 'manual' });
    expect(screen.getByText(t('workflowOption.triggerManual.help'))).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).toBeNull();

    await user.selectOptions(kind(), 'schedule');
    await user.type(screen.getByRole('textbox', { name: label('cron') }), '0 9 * * *');
    await user.tab();
    expect(onChange).toHaveBeenLastCalledWith({ on: 'schedule', cron: '0 9 * * *' });
  });

  it('keeps the fields both kinds share when the kind changes, and drops the rest', async () => {
    const user = userEvent.setup();
    const onChange = changes();
    render(
      <FieldHarness
        field={trigger}
        initial={{ on: 'schedule', cron: '0 9 * * *', where: 'src' }}
        onChange={onChange}
      />,
    );
    await user.selectOptions(kind(), 'files.changed');
    expect(onChange).toHaveBeenLastCalledWith({ on: 'files.changed', where: 'src' });
    expect(screen.getByRole('textbox', { name: label('where') })).toHaveValue('src');
  });

  it('keeps the kind when every field of it is emptied, and takes all out with no kind', async () => {
    const user = userEvent.setup();
    const onChange = changes();
    render(
      <FieldHarness
        field={trigger}
        initial={{ on: 'schedule', cron: '* * * * *' }}
        onChange={onChange}
      />,
    );
    await user.clear(screen.getByRole('textbox', { name: label('cron') }));
    await user.tab();
    expect(onChange).toHaveBeenLastCalledWith({ on: 'schedule' });
    await user.selectOptions(kind(), '');
    expect(onChange).toHaveBeenLastCalledWith(undefined);
  });

  it('reads a kind it does not know as none of its kinds', () => {
    render(<FieldHarness field={trigger} initial={{ on: 42 }} onChange={changes()} />);
    expect(kind()).toHaveValue('');
    expect(screen.queryByText(/./, { selector: 'p' })).toBeNull();
  });
});

describe('a list of a fixed set — plan 42, B-02', () => {
  const notifyOn = aField('notifyOn', 'list', {
    item: aField('notifyOn', 'enum', { options: ['runStarted', 'runFailed', 'budget80'] }),
  });
  const box = (value: string) =>
    screen.getByRole('checkbox', {
      name: new RegExp(`^${t(`workflowOption.notifyOn${value}.label`).replace('%', '\\%')}`),
    });

  it('draws a box for each value, with what it means, in the order of the set', async () => {
    const user = userEvent.setup();
    const onChange = changes();
    render(<FieldHarness field={notifyOn} initial={['runFailed']} onChange={onChange} />);
    expect(screen.getByText(t('workflowOption.notifyOnBudget80.help'))).toBeInTheDocument();
    expect(box('RunFailed')).toBeChecked();
    await user.click(box('RunStarted'));
    expect(onChange).toHaveBeenLastCalledWith(['runStarted', 'runFailed']);
  });

  it('keeps a value the set does not know, whatever is checked', async () => {
    const user = userEvent.setup();
    const onChange = changes();
    render(<FieldHarness field={notifyOn} initial={['legacy', 'runFailed']} onChange={onChange} />);
    await user.click(box('Budget80'));
    expect(onChange).toHaveBeenLastCalledWith(['runFailed', 'budget80', 'legacy']);
    await user.click(box('RunFailed'));
    await user.click(box('Budget80'));
    expect(onChange).toHaveBeenLastCalledWith(['legacy']);
  });

  it('takes the list out when the last box is unchecked', async () => {
    const user = userEvent.setup();
    const onChange = changes();
    render(<FieldHarness field={notifyOn} initial={['runFailed']} onChange={onChange} />);
    await user.click(box('RunFailed'));
    expect(onChange).toHaveBeenLastCalledWith(undefined);
  });

  it('reads a value that is not a list as nothing checked', () => {
    render(<FieldHarness field={notifyOn} initial="runFailed" onChange={changes()} />);
    expect(box('RunFailed')).not.toBeChecked();
  });
});

describe('a list — plan 42, B-02', () => {
  const paths = aField('paths', 'list', { max: 3, item: aField('paths', 'text') });
  const item = (index: number) => screen.getAllByRole('textbox', { name: label('paths') })[index];
  const add = () => screen.getByRole('button', { name: t('workflowEditor.field.addItem') });

  it('says it is empty, and adds an item to write in', async () => {
    const user = userEvent.setup();
    const onChange = changes();
    render(<FieldHarness field={paths} onChange={onChange} />);
    expect(screen.getByText(t('workflowEditor.field.emptyList'))).toBeInTheDocument();
    await user.click(add());
    expect(onChange).toHaveBeenLastCalledWith(['']);
    await user.type(item(0) as HTMLElement, 'src/**');
    await user.tab();
    expect(onChange).toHaveBeenLastCalledWith(['src/**']);
  });

  it('moves an item up and down, never past the ends', async () => {
    const user = userEvent.setup();
    const onChange = changes();
    render(<FieldHarness field={paths} initial={['a', 'b', 'c']} onChange={onChange} />);
    const up = screen.getAllByRole('button', { name: t('workflowEditor.field.moveUp') });
    const down = screen.getAllByRole('button', { name: t('workflowEditor.field.moveDown') });
    expect(up[0]).toBeDisabled();
    expect(down[2]).toBeDisabled();
    await user.click(up[1] as HTMLElement);
    expect(onChange).toHaveBeenLastCalledWith(['b', 'a', 'c']);
    await user.click(
      screen.getAllByRole('button', { name: t('workflowEditor.field.moveDown') })[1] as HTMLElement,
    );
    expect(onChange).toHaveBeenLastCalledWith(['b', 'c', 'a']);
  });

  it('stops adding at the ceiling, removes an item, and the list with its last one', async () => {
    const user = userEvent.setup();
    const onChange = changes();
    render(<FieldHarness field={paths} initial={['a', 'b', 'c']} onChange={onChange} />);
    expect(add()).toBeDisabled();
    await user.click(
      screen.getAllByRole('button', {
        name: t('workflowEditor.field.removeItem'),
      })[1] as HTMLElement,
    );
    expect(onChange).toHaveBeenLastCalledWith(['a', 'c']);
    expect(add()).toBeEnabled();
    await user.clear(item(0) as HTMLElement);
    await user.tab();
    expect(onChange).toHaveBeenLastCalledWith(['c']);
    await user.click(screen.getByRole('button', { name: t('workflowEditor.field.removeItem') }));
    expect(onChange).toHaveBeenLastCalledWith(undefined);
  });

  it('adds an object to a list of objects, and has no ceiling when the catalogue gives none', async () => {
    const user = userEvent.setup();
    const onChange = changes();
    const answers = aField('answers', 'list', {
      item: aField('answers', 'object', { children: [aField('text', 'text')] }),
    });
    render(<FieldHarness field={answers} initial={[{ text: 'a' }]} onChange={onChange} />);
    await user.click(add());
    expect(onChange).toHaveBeenLastCalledWith([{ text: 'a' }, {}]);
  });

  it('says the problem of an item under it', () => {
    render(
      <FieldHarness
        field={paths}
        initial={['a']}
        context={aFieldContext({ issuesAt: (path) => (path === 'paths.0' ? ['bad item'] : []) })}
        onChange={changes()}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('bad item');
  });
});

describe('a map — plan 42, B-02', () => {
  const inputs = aField('inputs', 'map', {
    entry: aField('inputs', 'object', {
      children: [aField('label', 'text'), aField('required', 'boolean')],
    }),
  });
  const name = () => screen.getByRole('textbox', { name: t('workflowEditor.field.entryName') });
  const add = () => screen.getByRole('button', { name: t('workflowEditor.field.addEntry') });

  it('adds an entry by its name, and edits what it holds', async () => {
    const user = userEvent.setup();
    const onChange = changes();
    render(<FieldHarness field={inputs} onChange={onChange} />);
    expect(add()).toBeDisabled();
    await user.type(name(), ' topic ');
    await user.click(add());
    expect(onChange).toHaveBeenLastCalledWith({ topic: {} });
    expect(name()).toHaveValue('');
    expect(screen.getByText('topic', { selector: 'code' })).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: label('label') }), 'Topic');
    await user.tab();
    expect(onChange).toHaveBeenLastCalledWith({ topic: { label: 'Topic' } });
  });

  it('refuses a name already taken, saying so', async () => {
    const user = userEvent.setup();
    render(<FieldHarness field={inputs} initial={{ topic: {} }} onChange={changes()} />);
    await user.type(name(), 'topic');
    expect(add()).toBeDisabled();
    expect(name()).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText(t('workflowEditor.field.entryTaken'))).toBeInTheDocument();
  });

  it('removes an entry, and the map with its last one; an emptied entry stays', async () => {
    const user = userEvent.setup();
    const onChange = changes();
    render(
      <FieldHarness
        field={inputs}
        initial={{ topic: { label: 'Topic' }, depth: {} }}
        onChange={onChange}
      />,
    );
    const [topic] = screen.getAllByRole('textbox', { name: label('label') });
    expect(topic).toHaveValue('Topic');
    await user.clear(topic as HTMLElement);
    await user.tab();
    expect(onChange).toHaveBeenLastCalledWith({ topic: {}, depth: {} });
    await user.click(
      screen.getByRole('button', {
        name: t('workflowEditor.field.removeEntry', { name: 'depth' }),
      }),
    );
    expect(onChange).toHaveBeenLastCalledWith({ topic: {} });
    await user.click(
      screen.getByRole('button', {
        name: t('workflowEditor.field.removeEntry', { name: 'topic' }),
      }),
    );
    expect(onChange).toHaveBeenLastCalledWith(undefined);
  });

  it('adds an empty text to a map of texts, and reads what is not a map as empty', async () => {
    const user = userEvent.setup();
    const onChange = changes();
    const headers = aField('inputs', 'map', { entry: aField('label', 'text') });
    render(<FieldHarness field={headers} initial={['x']} onChange={onChange} />);
    await user.type(name(), 'accept');
    await user.click(add());
    expect(onChange).toHaveBeenLastCalledWith({ accept: '' });
  });
});

describe('the frame of a field', () => {
  it('says a field is required, asks the assistant about it, and notes a capability its agent lacks', async () => {
    const user = userEvent.setup();
    const ask = vi.fn();
    render(
      <FieldHarness
        field={aField('output', 'text', { required: true, capability: 'structuredOutput' })}
        context={aFieldContext({ ask })}
        onChange={changes()}
      />,
    );
    expect(screen.getByText(t('workflowEditor.field.required'))).toBeInTheDocument();
    expect(screen.getByRole('note')).toHaveTextContent(
      t('workflowEditor.form.capability', { engine: 'Claude' }),
    );
    await user.click(
      screen.getByRole('button', {
        name: t('workflowEditor.field.ask', { field: label('output') }),
      }),
    );
    expect(ask).toHaveBeenCalledWith('output', label('output'));
  });

  it('asks nothing of a field inside a group, nor notes a capability the agent has', () => {
    render(
      <FieldHarness
        field={aField('output', 'text', { capability: 'structuredOutput' })}
        context={aFieldContext({ ask: vi.fn(), capabilities: ['structuredOutput'] })}
        nested
        onChange={changes()}
      />,
    );
    expect(
      screen.queryByRole('button', {
        name: t('workflowEditor.field.ask', { field: label('output') }),
      }),
    ).toBeNull();
    expect(screen.queryByRole('note')).toBeNull();
    expect(screen.queryByText(t('workflowEditor.field.required'))).toBeNull();
  });

  it('names a bare control for whoever cannot see the header, with its problem under it', async () => {
    const user = userEvent.setup();
    render(
      <FieldHarness
        field={aField('title', 'text', { required: true })}
        initial="x"
        bare
        onChange={changes()}
      />,
    );
    const box = screen.getByRole('textbox', { name: label('title') });
    await user.clear(box);
    await user.tab();
    expect(screen.getByRole('alert')).toHaveTextContent(
      t('workflowEditor.form.required', { field: label('title') }),
    );
    expect(screen.queryByText(t('workflowEditor.field.required'))).toBeNull();
  });

  it('draws a bare structure without a label of its own', () => {
    render(
      <FieldHarness
        field={aField('limits', 'object', { children: [aField('maxSessions', 'number')] })}
        bare
        onChange={changes()}
      />,
    );
    expect(screen.getByRole('textbox', { name: label('maxSessions') })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('workflowEditor.field.editText') })).toBeNull();
  });
});
