import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { FieldEditor } from '@/features/workflow-editor/components/fields/FieldEditor';
import { rowsOf } from '@/features/workflow-editor/components/fields/LongTextControl';
import { render, translator } from '../../../support/render';
import { FieldHarness, aField, aFieldContext, changes } from '../../../support/workflow-fields';

const t = translator('en');
const label = (name: string): string => t(`workflowField.${name}.label`);

afterEach(() => {
  vi.restoreAllMocks();
});

describe('a duration — plan 42, B-03', () => {
  const timeout = aField('timeout', 'duration');
  const box = (unit: 'days' | 'hours' | 'minutes' | 'seconds') =>
    screen.getByRole('spinbutton', { name: t(`workflowEditor.duration.${unit}`) });

  it('draws a box for each part and reads the duration back in words', () => {
    render(<FieldHarness field={timeout} initial="1h30m" onChange={changes()} />);
    expect(box('days')).toHaveValue(null);
    expect(box('hours')).toHaveValue(1);
    expect(box('minutes')).toHaveValue(30);
    expect(box('seconds')).toHaveValue(null);
    expect(
      screen.getByText(t('workflowEditor.duration.reads', { text: '1 hour and 30 minutes' })),
    ).toBeInTheDocument();
  });

  it('commits the boxes when the person leaves one, never while they write', async () => {
    const user = userEvent.setup();
    const onChange = changes();
    render(<FieldHarness field={timeout} initial="1h30m" onChange={onChange} />);
    await user.clear(box('hours'));
    await user.type(box('hours'), '2');
    expect(onChange).not.toHaveBeenCalled();
    await user.tab();
    expect(onChange).toHaveBeenLastCalledWith('2h30m');
  });

  it('takes out the value when every box is emptied, and reads that the default applies', async () => {
    const user = userEvent.setup();
    const onChange = changes();
    render(<FieldHarness field={timeout} initial="45s" onChange={onChange} />);
    await user.clear(box('seconds'));
    await user.tab();
    expect(onChange).toHaveBeenLastCalledWith(undefined);
    expect(screen.getByText(t('workflowEditor.duration.empty'))).toBeInTheDocument();
  });

  it('reads a negative or a broken number in a box as nothing', () => {
    const onChange = changes();
    render(<FieldHarness field={timeout} initial="5m" onChange={onChange} />);
    fireEvent.change(box('minutes'), { target: { value: '-3' } });
    fireEvent.blur(box('minutes'));
    expect(onChange).toHaveBeenLastCalledWith(undefined);
  });

  it('writes a quick choice at once, and marks the one in use', async () => {
    const user = userEvent.setup();
    const onChange = changes();
    render(<FieldHarness field={timeout} onChange={onChange} />);
    expect(screen.getByText(t('workflowEditor.duration.empty'))).toBeInTheDocument();
    const quick = screen.getByRole('button', { name: '15m' });
    expect(quick).toHaveAttribute('aria-pressed', 'false');
    await user.click(quick);
    expect(onChange).toHaveBeenLastCalledWith('15m');
    expect(quick).toHaveAttribute('aria-pressed', 'true');
    expect(box('minutes')).toHaveValue(15);
    // The same choice again writes the same value — nothing else changes.
    await user.click(quick);
    expect(onChange).toHaveBeenLastCalledWith('15m');
  });

  it('switches to the text and back, keeping the value', async () => {
    const user = userEvent.setup();
    const onChange = changes();
    render(<FieldHarness field={timeout} initial="2h" onChange={onChange} />);
    await user.click(screen.getByRole('button', { name: t('workflowEditor.duration.typed') }));
    const text = screen.getByRole('textbox', { name: label('timeout') });
    expect(text).toHaveValue('2h');
    expect(screen.getByText(t('workflowEditor.duration.typedHelp'))).toBeInTheDocument();
    await user.clear(text);
    await user.type(text, '1d2h');
    await user.tab();
    expect(onChange).toHaveBeenLastCalledWith('1d2h');
    await user.click(screen.getByRole('button', { name: t('workflowEditor.duration.controls') }));
    expect(box('days')).toHaveValue(1);
  });

  it('opens a value the boxes cannot hold as text, with no way back and no reading', () => {
    render(<FieldHarness field={timeout} initial="{{ inputs.wait }}" onChange={changes()} />);
    expect(screen.getByRole('textbox', { name: label('timeout') })).toHaveValue(
      '{{ inputs.wait }}',
    );
    expect(
      screen.getByRole('button', { name: t('workflowEditor.duration.controls') }),
    ).toBeDisabled();
    expect(screen.queryByText(/Reads as/)).toBeNull();
  });

  it('follows a value changed elsewhere', () => {
    const onChange = changes();
    const { rerender } = render(
      <FieldHarness key="a" field={timeout} initial="5m" onChange={onChange} />,
    );
    expect(box('minutes')).toHaveValue(5);
    rerender(<FieldHarness key="b" field={timeout} initial="1d" onChange={onChange} />);
    expect(box('days')).toHaveValue(1);
    expect(box('minutes')).toHaveValue(null);
  });
});

describe('a time zone — plan 42, B-03', () => {
  const zone = aField('timezone', 'timezone');
  const mine = Intl.DateTimeFormat().resolvedOptions().timeZone;

  it("says an empty zone is the server's, and puts the person's own a click away", async () => {
    const user = userEvent.setup();
    const onChange = changes();
    render(<FieldHarness field={zone} onChange={onChange} />);
    expect(screen.getByText(t('workflowEditor.zone.server'))).toBeInTheDocument();
    expect(document.querySelectorAll('datalist option').length).toBeGreaterThan(10);
    await user.click(
      screen.getByRole('button', { name: t('workflowEditor.zone.useMine', { zone: mine }) }),
    );
    expect(onChange).toHaveBeenLastCalledWith(mine);
    expect(
      screen.queryByRole('button', { name: t('workflowEditor.zone.useMine', { zone: mine }) }),
    ).toBeNull();
  });

  it('says what time it is in a known zone', () => {
    render(<FieldHarness field={zone} initial="America/Sao_Paulo" onChange={changes()} />);
    expect(screen.getByText(/^Now there: /)).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: label('timezone') })).toHaveAttribute(
      'aria-invalid',
      'false',
    );
  });

  it('marks a zone the browser does not know', () => {
    render(<FieldHarness field={zone} initial="Mars/Olympus" onChange={changes()} />);
    expect(screen.getByRole('alert')).toHaveTextContent(t('workflowEditor.zone.invalid'));
    expect(screen.getByRole('combobox', { name: label('timezone') })).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });

  it('commits the zone trimmed on leaving it, and nothing when emptied', async () => {
    const user = userEvent.setup();
    const onChange = changes();
    render(<FieldHarness field={zone} initial="UTC" onChange={onChange} />);
    const input = screen.getByRole('combobox', { name: label('timezone') });
    await user.clear(input);
    await user.type(input, '  Europe/Paris ');
    await user.tab();
    expect(onChange).toHaveBeenLastCalledWith('Europe/Paris');
    await user.clear(input);
    await user.tab();
    expect(onChange).toHaveBeenLastCalledWith(undefined);
  });
});

describe('a schedule — plan 42, B-03', () => {
  const cron = aField('cron', 'cron');
  const repeats = () => screen.getByRole('combobox', { name: label('cron') });
  const reads = () => screen.getByText(/^Runs |^A schedule/);

  it('starts with nothing chosen and asks for nothing else', () => {
    render(<FieldHarness field={cron} onChange={changes()} />);
    expect(repeats()).toHaveValue('');
    expect(
      within(repeats()).getByRole('option', { name: t('workflowEditor.field.notChosen') }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/^Runs /)).toBeNull();
  });

  it('writes each way to repeat, and reads it back beside its expression', async () => {
    const user = userEvent.setup();
    const onChange = changes();
    render(<FieldHarness field={cron} onChange={onChange} />);
    const expected: Record<string, string> = {
      daily: '0 9 * * *',
      weekdays: '0 9 * * 1-5',
      weekly: '0 9 * * 1',
      monthly: '0 9 1 * *',
      hourly: '0 * * * *',
      everyMinutes: '*/15 * * * *',
    };
    for (const [mode, expression] of Object.entries(expected)) {
      await user.selectOptions(repeats(), mode);
      expect(onChange).toHaveBeenLastCalledWith(expression);
      expect(screen.getByText(expression, { selector: 'code' })).toBeInTheDocument();
    }
    expect(reads()).toHaveTextContent(t('workflowEditor.cron.readsEveryMinutes', { count: 15 }));
    expect(
      within(repeats()).queryByRole('option', { name: t('workflowEditor.field.notChosen') }),
    ).toBeNull();
  });

  it('changes the time of a daily schedule, and reads an emptied time as midnight', () => {
    const onChange = changes();
    render(<FieldHarness field={cron} initial="0 9 * * *" onChange={onChange} />);
    const time = screen.getByLabelText(t('workflowEditor.cron.time'));
    expect(time).toHaveValue('09:00');
    expect(reads()).toHaveTextContent(t('workflowEditor.cron.readsDaily', { time: '09:00' }));
    fireEvent.change(time, { target: { value: '14:30' } });
    expect(onChange).toHaveBeenLastCalledWith('30 14 * * *');
    fireEvent.change(time, { target: { value: '' } });
    expect(onChange).toHaveBeenLastCalledWith('0 0 * * *');
  });

  it('toggles the weekdays, never taking out the last one', async () => {
    const user = userEvent.setup();
    const onChange = changes();
    render(<FieldHarness field={cron} initial="0 9 * * 1" onChange={onChange} />);
    const days = screen.getByRole('group', { name: t('workflowEditor.cron.days') });
    const monday = within(days).getByRole('button', { name: 'Mon' });
    expect(monday).toHaveAttribute('aria-pressed', 'true');
    await user.click(monday);
    expect(onChange).not.toHaveBeenCalled();
    await user.click(within(days).getByRole('button', { name: 'Wed' }));
    expect(onChange).toHaveBeenLastCalledWith('0 9 * * 1,3');
    expect(reads()).toHaveTextContent('Runs on Monday and Wednesday at 09:00.');
    await user.click(within(days).getByRole('button', { name: 'Mon' }));
    expect(onChange).toHaveBeenLastCalledWith('0 9 * * 3');
  });

  it('keeps each number inside its bounds', () => {
    const onChange = changes();
    const { unmount } = render(
      <FieldHarness field={cron} initial="0 9 1 * *" onChange={onChange} />,
    );
    const day = screen.getByRole('spinbutton', { name: t('workflowEditor.cron.dayOfMonth') });
    fireEvent.change(day, { target: { value: '40' } });
    expect(onChange).toHaveBeenLastCalledWith('0 9 31 * *');
    fireEvent.change(day, { target: { value: '' } });
    expect(onChange).toHaveBeenLastCalledWith('0 9 31 * *');
    expect(reads()).toHaveTextContent(
      t('workflowEditor.cron.readsMonthly', { day: 31, time: '09:00' }),
    );
    unmount();

    render(<FieldHarness field={cron} initial="*/15 * * * *" onChange={onChange} />);
    const every = screen.getByRole('spinbutton', { name: t('workflowEditor.cron.interval') });
    fireEvent.change(every, { target: { value: '0' } });
    expect(onChange).toHaveBeenLastCalledWith('*/1 * * * *');
  });

  it('changes the minute of an hourly schedule', () => {
    const onChange = changes();
    render(<FieldHarness field={cron} initial="5 * * * *" onChange={onChange} />);
    fireEvent.change(screen.getByRole('spinbutton', { name: t('workflowEditor.cron.minute') }), {
      target: { value: '45' },
    });
    expect(onChange).toHaveBeenLastCalledWith('45 * * * *');
    expect(reads()).toHaveTextContent(t('workflowEditor.cron.readsHourly', { minute: 45 }));
  });

  it('opens what no mode says as the expression by hand, and commits it trimmed', async () => {
    const user = userEvent.setup();
    const onChange = changes();
    render(<FieldHarness field={cron} initial="0 9 * * 1-3" onChange={onChange} />);
    expect(repeats()).toHaveValue('custom');
    const expression = screen.getByRole('textbox', { name: t('workflowEditor.cron.expression') });
    expect(expression).toHaveValue('0 9 * * 1-3');
    expect(screen.getByText(t('workflowEditor.cron.customHelp'))).toBeInTheDocument();
    await user.clear(expression);
    await user.type(expression, ' 0 10 * * 2-4 ');
    await user.tab();
    expect(onChange).toHaveBeenLastCalledWith('0 10 * * 2-4');
    await user.clear(expression);
    await user.tab();
    expect(onChange).toHaveBeenLastCalledWith(undefined);
  });

  it('writes a schedule of a mode by hand without changing it, and leaves it back to a mode', async () => {
    const user = userEvent.setup();
    const onChange = changes();
    render(<FieldHarness field={cron} initial="0 9 * * *" onChange={onChange} />);
    await user.selectOptions(repeats(), 'custom');
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('textbox', { name: t('workflowEditor.cron.expression') })).toHaveValue(
      '0 9 * * *',
    );
    await user.selectOptions(repeats(), 'weekdays');
    expect(onChange).toHaveBeenLastCalledWith('0 9 * * 1-5');
    expect(screen.queryByRole('textbox', { name: t('workflowEditor.cron.expression') })).toBeNull();
  });
});

describe('a long text — plan 42, B-05', () => {
  it('grows with the text, counts its lines and commits on leaving', async () => {
    const user = userEvent.setup();
    const onChange = changes();
    render(<FieldHarness field={aField('notes', 'longText')} onChange={onChange} />);
    const box = screen.getByRole('textbox', { name: label('notes') });
    expect(box).toHaveAttribute('rows', '4');
    expect(screen.getByText(t('workflowEditor.longText.lines', { count: 0 }))).toBeInTheDocument();
    expect(
      screen.queryByRole('combobox', { name: t('workflowEditor.longText.insert') }),
    ).toBeNull();
    await user.type(box, 'one{Enter}two');
    expect(screen.getByText(t('workflowEditor.longText.lines', { count: 2 }))).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
    await user.tab();
    expect(onChange).toHaveBeenLastCalledWith('one\ntwo');
    await user.clear(box);
    await user.tab();
    expect(onChange).toHaveBeenLastCalledWith(undefined);
  });

  it('puts a value where the cursor is, and commits it at once', async () => {
    const user = userEvent.setup();
    const onChange = changes();
    render(
      <FieldHarness
        field={aField('prompt', 'longTemplate')}
        initial="Read  now"
        onChange={onChange}
      />,
    );
    const box = screen.getByRole('textbox', { name: label('prompt') }) as HTMLTextAreaElement;
    expect(screen.getByText(t('workflowEditor.longText.insertHelp'))).toBeInTheDocument();
    box.setSelectionRange(5, 5);
    await user.selectOptions(
      screen.getByRole('combobox', { name: t('workflowEditor.longText.insert') }),
      '{{ inputs.topic }}',
    );
    expect(onChange).toHaveBeenLastCalledWith('Read {{ inputs.topic }} now');
    expect(box).toHaveValue('Read {{ inputs.topic }} now');
  });

  it('puts a value at the end when the box says no cursor, and nothing for the empty choice', async () => {
    const user = userEvent.setup();
    const onChange = changes();
    vi.spyOn(HTMLTextAreaElement.prototype, 'selectionStart', 'get').mockReturnValue(null as never);
    vi.spyOn(HTMLTextAreaElement.prototype, 'selectionEnd', 'get').mockReturnValue(null as never);
    render(
      <FieldHarness field={aField('prompt', 'longTemplate')} initial="Read " onChange={onChange} />,
    );
    const insert = screen.getByRole('combobox', { name: t('workflowEditor.longText.insert') });
    await user.selectOptions(insert, '');
    expect(onChange).not.toHaveBeenCalled();
    await user.selectOptions(insert, '{{ steps.plan.output }}');
    expect(onChange).toHaveBeenLastCalledWith('Read {{ steps.plan.output }}');
  });

  it('offers nothing to insert when the form has nothing to complete with', () => {
    render(
      <FieldHarness
        field={aField('prompt', 'longTemplate')}
        context={aFieldContext({ completions: [] })}
        onChange={changes()}
      />,
    );
    expect(
      screen.queryByRole('combobox', { name: t('workflowEditor.longText.insert') }),
    ).toBeNull();
    expect(screen.getByRole('textbox', { name: label('prompt') })).toHaveAttribute(
      'placeholder',
      t('workflowEditor.field.templateExample', { example: '{{ inputs.name }}' }),
    );
  });

  it('fits its height to what it holds, up to a ceiling', () => {
    const height = vi
      .spyOn(HTMLTextAreaElement.prototype, 'scrollHeight', 'get')
      .mockReturnValue(1000);
    render(<FieldHarness field={aField('notes', 'longText')} initial="a" onChange={changes()} />);
    expect(screen.getByRole('textbox', { name: label('notes') }).style.height).toBe('440px');
    height.mockReturnValue(100);
    fireEvent.change(screen.getByRole('textbox', { name: label('notes') }), {
      target: { value: 'b' },
    });
    expect(screen.getByRole('textbox', { name: label('notes') }).style.height).toBe('102px');
  });

  it('gives as many rows as lines, one spare, between the floor and the ceiling', () => {
    expect(rowsOf('')).toBe(4);
    expect(rowsOf('1\n2\n3\n4')).toBe(5);
    expect(rowsOf('x\n'.repeat(40))).toBe(18);
  });
});

describe('the plain controls', () => {
  it('reads a whole number, and refuses what is not one before the text', async () => {
    const user = userEvent.setup();
    const onChange = changes();
    render(<FieldHarness field={aField('maxVisits', 'number', { max: 10 })} onChange={onChange} />);
    const box = screen.getByRole('textbox', { name: label('maxVisits') });
    expect(box).toHaveAttribute('inputmode', 'numeric');
    await user.type(box, '7');
    await user.tab();
    expect(onChange).toHaveBeenLastCalledWith(7);
    onChange.mockClear();
    // A number field of the format is never a template: what is not a whole number is refused.
    for (const written of ['{{{{ inputs.n }}', 'many', '2.5']) {
      await user.clear(box);
      await user.type(box, written);
      await user.tab();
      expect(onChange).not.toHaveBeenCalled();
      expect(screen.getByRole('alert')).toHaveTextContent(
        t('workflowEditor.form.number', { field: label('maxVisits') }),
      );
    }
    await user.clear(box);
    await user.type(box, '11');
    await user.tab();
    expect(screen.getByRole('alert')).toHaveTextContent(
      t('workflowEditor.form.ceiling', { field: label('maxVisits'), max: 10 }),
    );
    await user.clear(box);
    await user.tab();
    expect(onChange).toHaveBeenLastCalledWith(undefined);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('keeps the words being written when the value changes elsewhere, and follows it when not', () => {
    const field = aField('title', 'text');
    const onChange = vi.fn();
    const draw = (value: string) => (
      <FieldEditorOf field={field} value={value} onChange={onChange} />
    );
    const { rerender } = render(draw('one'));
    const box = screen.getByRole('textbox', { name: label('title') });
    rerender(draw('two'));
    expect(box).toHaveValue('two');
    act(() => {
      box.focus();
    });
    fireEvent.change(box, { target: { value: 'mine' } });
    rerender(draw('three'));
    expect(box).toHaveValue('mine');
  });

  it('says yes or no beside a box, and takes an optional one out when unchecked', async () => {
    const user = userEvent.setup();
    const onChange = changes();
    render(<FieldHarness field={aField('closeAfter', 'boolean')} onChange={onChange} />);
    const box = screen.getByLabelText(label('closeAfter'));
    expect(box).toHaveRole('checkbox');
    expect(screen.getByText(t('workflowEditor.field.no'))).toBeInTheDocument();
    await user.click(box);
    expect(onChange).toHaveBeenLastCalledWith(true);
    expect(screen.getByText(t('workflowEditor.field.yes'))).toBeInTheDocument();
    await user.click(box);
    expect(onChange).toHaveBeenLastCalledWith(undefined);
  });

  it('writes false for a required box unchecked', async () => {
    const user = userEvent.setup();
    const onChange = changes();
    render(
      <FieldHarness
        field={aField('closeAfter', 'boolean', { required: true })}
        initial
        onChange={onChange}
      />,
    );
    await user.click(screen.getByLabelText(label('closeAfter')));
    expect(onChange).toHaveBeenLastCalledWith(false);
  });

  it('names each value of a fixed set and says what the chosen one does', async () => {
    const user = userEvent.setup();
    const onChange = changes();
    render(
      <FieldHarness
        field={aField('waitFor', 'enum', { options: ['turn', 'close'] })}
        onChange={onChange}
      />,
    );
    const select = screen.getByRole('combobox', { name: label('waitFor') });
    await user.selectOptions(select, 'close');
    expect(onChange).toHaveBeenLastCalledWith('close');
    expect(screen.getByText(t('workflowOption.waitForClose.help'))).toBeInTheDocument();
    await user.selectOptions(select, '');
    expect(onChange).toHaveBeenLastCalledWith(undefined);
    expect(screen.queryByText(t('workflowOption.waitForClose.help'))).toBeNull();
  });

  it('says nothing of a value the set does not have', () => {
    render(
      <FieldHarness
        field={aField('waitFor', 'enum', { options: ['turn'] })}
        initial="later"
        onChange={changes()}
      />,
    );
    expect(screen.queryByText(t('workflowOption.waitForTurn.help'))).toBeNull();
  });

  it('chooses an engine of the installation, keeps one it does not have, and empties to the default', async () => {
    const user = userEvent.setup();
    const onChange = changes();
    render(<FieldHarness field={aField('engine', 'engine')} initial="gone" onChange={onChange} />);
    const select = screen.getByRole('combobox', { name: label('engine') });
    expect(
      within(select)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual([t('workflowEditor.field.defaultEngine'), 'gone', 'Claude']);
    await user.selectOptions(select, 'claude');
    expect(onChange).toHaveBeenLastCalledWith('claude');
    expect(within(select).queryByRole('option', { name: 'gone' })).toBeNull();
    await user.selectOptions(select, '');
    expect(onChange).toHaveBeenLastCalledWith(undefined);
  });

  it('completes a template with the steps before and the inputs', () => {
    render(<FieldHarness field={aField('title', 'template')} onChange={changes()} />);
    expect(
      [...document.querySelectorAll('datalist option')].map(
        (option) => (option as HTMLOptionElement).value,
      ),
    ).toEqual(['{{ steps.plan.output }}', '{{ inputs.topic }}']);
  });
});

describe('what a step does when it fails — plan 42, B-06', () => {
  const onError = aField('onError', 'fallback', {
    options: ['fail', 'continue'],
    children: [aField('goto', 'text')],
  });
  const way = () => screen.getByRole('combobox', { name: label('onError') });

  it('chooses a fixed way, with what it does', async () => {
    const user = userEvent.setup();
    const onChange = changes();
    render(<FieldHarness field={onError} onChange={onChange} />);
    await user.selectOptions(way(), 'continue');
    expect(onChange).toHaveBeenLastCalledWith('continue');
    expect(screen.getByText(t('workflowOption.onErrorContinue.help'))).toBeInTheDocument();
    await user.selectOptions(way(), '');
    expect(onChange).toHaveBeenLastCalledWith(undefined);
  });

  it('goes to another step chosen from the steps, never typed', async () => {
    const user = userEvent.setup();
    const onChange = changes();
    render(<FieldHarness field={onError} initial="fail" onChange={onChange} />);
    await user.selectOptions(way(), '$goto');
    expect(onChange).toHaveBeenLastCalledWith({ goto: 'plan' });
    expect(screen.getByText(t('workflowEditor.field.gotoHelp'))).toBeInTheDocument();
    await user.selectOptions(
      screen.getByRole('combobox', { name: t('workflowEditor.field.gotoStep') }),
      'review',
    );
    expect(onChange).toHaveBeenLastCalledWith({ goto: 'review' });
  });

  it('draws a step to go to as the control, not as text', () => {
    render(<FieldHarness field={onError} initial={{ goto: 'review' }} onChange={changes()} />);
    expect(way()).toHaveValue('$goto');
    expect(screen.getByRole('combobox', { name: t('workflowEditor.field.gotoStep') })).toHaveValue(
      'review',
    );
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('goes to nowhere when the workflow has no step yet', async () => {
    const user = userEvent.setup();
    const onChange = changes();
    render(
      <FieldHarness
        field={onError}
        initial={{ goto: '' }}
        context={aFieldContext({ steps: [] })}
        onChange={onChange}
      />,
    );
    expect(way()).toHaveValue('');
    await user.selectOptions(way(), '$goto');
    expect(onChange).toHaveBeenLastCalledWith({ goto: '' });
  });
});

/** One field drawn with a value the test hands it, as a form whose text changes elsewhere. */
function FieldEditorOf({
  field,
  value,
  onChange,
}: {
  readonly field: ReturnType<typeof aField>;
  readonly value: unknown;
  onChange(value: unknown): void;
}): React.JSX.Element {
  return (
    <FieldEditor
      field={field}
      value={value}
      path={field.name}
      context={aFieldContext()}
      onChange={onChange}
    />
  );
}
