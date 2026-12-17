import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { parse } from 'yaml';
import type { WorkflowGraph } from '@remote-claude/contracts';

import { commandRegistry } from '@/features/commands';
import { setCanvasLoader } from '@/features/workflow-flow';
import type { WorkflowGraphViewProps } from '@/features/workflow-flow';
import { WorkflowEditor } from '@/features/workflow-editor';
import {
  forgetWorkflowModels,
  textOfWorkflow,
} from '@/features/workflow-editor/lib/workflow-models';
import * as flowImage from '@/features/workflow-editor/lib/flow-image';
import * as files from '@/shared/lib/download';
import { readEditorLayout } from '@/features/workflow-editor/hooks/useEditorLayout';
import { render, translator } from '../../../support/render';
import { aDetail, aVersion } from '../../../support/workflow-definitions';
import { aValidation, anAction, anEditorBackend } from '../../../support/workflow-editor';
import { aGraph, aNode } from '../../../support/workflow-graph';

const t = translator('en');

const TEXT = [
  'format: remote-claude/workflow@1',
  'name: review',
  'description: Reviews the work.',
  'trigger: { on: manual }',
  'steps:',
  '  first:',
  '    action: notify',
  '    message: one',
  '',
].join('\n');

function graphOf(placed: boolean): WorkflowGraph {
  return aGraph(
    [
      aNode(
        'first',
        'notify',
        { x: 0, y: 0 },
        {
          action: 'notify',
          position: { x: 0, y: 0, width: 220, height: 64, source: placed ? 'layout' : 'auto' },
        },
      ),
    ],
    [],
  );
}

function FakeCanvas(props: WorkflowGraphViewProps): React.JSX.Element {
  return <div role="group" aria-label={props.label} />;
}

afterEach(() => {
  forgetWorkflowModels();
  setCanvasLoader();
  vi.restoreAllMocks();
  localStorage.clear();
});

const TOP = [
  {
    name: 'name',
    type: 'text' as const,
    required: true,
    options: [],
    max: null,
    capability: null,
    labelKey: 'workflowField.name.label',
    helpKey: 'workflowField.name.help',
    children: [],
    item: null,
    entry: null,
    discriminator: null,
  },
  {
    name: 'description',
    type: 'text' as const,
    required: false,
    options: [],
    max: null,
    capability: null,
    labelKey: 'workflowField.description.label',
    helpKey: 'workflowField.description.help',
    children: [],
    item: null,
    entry: null,
    discriminator: null,
  },
  {
    name: 'limits',
    type: 'object' as const,
    required: false,
    options: [],
    max: null,
    capability: null,
    labelKey: 'workflowField.limits.label',
    helpKey: 'workflowField.limits.help',
    children: [],
    item: null,
    entry: null,
    discriminator: null,
  },
];

function open({ placed = false } = {}) {
  setCanvasLoader(() => Promise.resolve(FakeCanvas));
  const graph = graphOf(placed);
  const version = aVersion(3, TEXT);
  const errors = [
    {
      path: 'limits.timeout',
      line: 9,
      column: 3,
      messageKey: 'workflow.error.invalidType',
      params: {},
    },
  ];
  anEditorBackend({
    details: {
      'wf-1': aDetail(
        'wf-1',
        { ...version, graph, check: { ...version.check, valid: false, errors } },
        { name: 'review' },
      ),
    },
    actions: [anAction('notify', { node: 'notify', starter: 'message: "Something to tell."' })],
    // The drawing follows the way the text asks it to flow.
    validate: (yaml) =>
      Promise.resolve(
        aValidation(
          { ...graph, direction: yaml.includes('$direction: right') ? 'right' : 'down' },
          { valid: false, errors },
        ),
      ),
    answer: (verb, path) =>
      verb === 'get' && path === '/workflow-actions'
        ? Promise.resolve({
            actions: [anAction('notify', { node: 'notify' })],
            top: TOP,
          })
        : undefined,
  });
  render(<WorkflowEditor workflowId="wf-1" onBack={vi.fn()} />);
  return userEvent.setup();
}

const text = (): string => textOfWorkflow('wf-1') ?? '';

/** Runs a command of the editor as the palette of the app does. */
async function runCommand(id: string): Promise<void> {
  await act(async () => {
    await commandRegistry.command(`workflowEditor.${id}`)?.run();
  });
}

/**
 * A menu opened by its button and Enter: the resizable columns read every press on the page by where
 * it lands, and in jsdom everything lands at 0,0 — on their handle.
 */
async function openByKey(user: ReturnType<typeof userEvent.setup>, name: string): Promise<void> {
  screen.getByRole('button', { name }).focus();
  await user.keyboard('{Enter}');
}

async function ready(): Promise<void> {
  await screen.findByRole('group', {
    name: t('workflowEditor.flow.canvasLabel', { name: 'review' }),
  });
  await waitFor(() => {
    expect(textOfWorkflow('wf-1')).toBe(TEXT);
  });
}

describe('the mode Configuration — plan 40, B-14', () => {
  it('shows the top of the text by section, and a change rewrites only its line — S-67, S-68', async () => {
    const user = open();
    await ready();
    await user.click(screen.getByRole('button', { name: t('workflowEditor.top.modeConfig') }));

    const form = await screen.findByRole('form', { name: t('workflowEditor.config.title') });
    const general = within(form).getByRole('region', { name: t('workflowEditor.config.general') });
    const name = within(general).getByRole('textbox', { name: /Name/ });
    expect(name).toHaveValue('review');
    expect(within(general).getByRole('textbox', { name: /Description/ })).toHaveValue(
      'Reviews the work.',
    );

    await user.clear(name);
    await user.type(name, 'review it');
    name.blur();
    await waitFor(() => {
      expect(text()).toContain('name: review it\n');
    });
    expect(text()).toContain('description: Reviews the work.');
  });

  it('writes a field that holds a structure as its YAML, and refuses one that does not read — S-69', async () => {
    const user = open();
    await ready();
    await user.click(screen.getByRole('button', { name: t('workflowEditor.top.modeConfig') }));
    const limits = await screen.findByRole('region', { name: t('workflowEditor.config.limits') });
    const field = within(limits).getByRole('textbox', {
      name: t('workflowEditor.field.textOf', { field: t('workflowField.limits.label') }),
    });
    const apply = within(limits).getByRole('button', { name: t('workflowEditor.field.applyText') });

    await user.type(field, 'maxDepth: [[');
    expect(
      await within(limits).findByText(t('workflowEditor.field.yamlInvalidAt', { line: 1 })),
    ).toBeInTheDocument();
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(apply).toBeDisabled();
    field.blur();
    expect(text()).toBe(TEXT);

    await user.clear(field);
    await user.type(field, 'maxDepth: 3');
    await user.click(apply);
    await waitFor(() => {
      expect((parse(text()) as { limits: unknown }).limits).toEqual({ maxDepth: 3 });
    });
    await user.click(screen.getByRole('button', { name: t('workflowEditor.top.undo') }));
    expect(text()).toBe(TEXT);
  });

  it('shows the problem of a field beside it — S-70', async () => {
    const user = open();
    await ready();
    await user.click(screen.getByRole('button', { name: t('workflowEditor.top.modeConfig') }));
    const limits = await screen.findByRole('region', { name: t('workflowEditor.config.limits') });
    expect(within(limits).getByRole('alert')).toHaveTextContent(
      t('workflow.error.invalidType', {}),
    );
  });

  it('follows a change of the text and keeps the focus and the words of the field being written — S-71', async () => {
    const user = open();
    await ready();
    await user.click(screen.getByRole('button', { name: t('workflowEditor.top.modeConfig') }));
    const general = await screen.findByRole('region', { name: t('workflowEditor.config.general') });
    const description = within(general).getByRole('textbox', { name: /Description/ });
    await user.clear(description);
    await user.type(description, 'Changed.');
    description.blur();
    await waitFor(() => {
      expect(text()).toContain('description: Changed.\n');
    });

    // Someone writes the name; the text changes elsewhere before the field is left.
    const name = within(general).getByRole('textbox', { name: /Name/ });
    await user.type(name, ' now');
    await runCommand('undo');

    expect(text()).toContain('description: Reviews the work.\n');
    expect(within(general).getByRole('textbox', { name: /Description/ })).toHaveValue(
      'Reviews the work.',
    );
    const written = within(general).getByRole('textbox', { name: /Name/ });
    expect(written).toHaveFocus();
    expect(written).toHaveValue('review now');
  });

  it('opens the text on the lines of a section — S-72', async () => {
    const user = open();
    await ready();
    await user.click(screen.getByRole('button', { name: t('workflowEditor.top.modeConfig') }));
    const general = await screen.findByRole('region', { name: t('workflowEditor.config.general') });
    expect(general).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', {
        name: t('workflowEditor.config.showSection', {
          section: t('workflowEditor.config.general'),
        }),
      }),
    );
    expect(screen.getByRole('button', { name: t('workflowEditor.top.modeText') })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });
});

describe('the focus, the direction and the image — plan 40, B-16, B-19, B-21', () => {
  it('hides the columns in the focus mode, keeps it, and leaves it — S-100, S-101', async () => {
    const user = open();
    await ready();
    expect(screen.getByRole('region', { name: t('workflowEditor.palette.title') })).toBeVisible();
    await user.click(screen.getByRole('button', { name: t('workflowEditor.top.focus') }));

    expect(screen.queryByRole('region', { name: t('workflowEditor.palette.title') })).toBeNull();
    expect(screen.queryByRole('region', { name: t('workflowEditor.problems.title') })).toBeNull();
    expect(readEditorLayout('wf-1').focus).toBe(true);

    await user.click(screen.getByRole('button', { name: t('workflowEditor.top.unfocus') }));
    expect(screen.getByRole('region', { name: t('workflowEditor.palette.title') })).toBeVisible();
  });

  it('turns the drawing right and back, as the text says — S-75, S-77', async () => {
    const user = open();
    await ready();
    await user.click(screen.getByRole('button', { name: t('workflowEditor.flow.toRight') }));
    expect((parse(text()) as { layout: unknown }).layout).toEqual({ $direction: 'right' });
  });

  it('offers to place the steps anew when some were placed by hand — S-76', async () => {
    const user = open({ placed: true });
    await ready();
    await user.click(screen.getByRole('button', { name: t('workflowEditor.flow.toRight') }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('exports the drawing as SVG, named by the workflow — S-89', async () => {
    const saved = vi.spyOn(files, 'saveFile').mockImplementation(() => undefined);
    const user = open();
    await ready();
    await openByKey(user, t('workflowEditor.flow.export'));
    await user.click(
      await screen.findByRole('menuitem', { name: t('workflowEditor.flow.exportSvg') }),
    );
    expect(saved).toHaveBeenCalledWith(expect.any(Blob), 'review-v3.svg');
  });

  it('says when the PNG could not be drawn, the text untouched — S-92', async () => {
    vi.spyOn(flowImage, 'svgToPng').mockRejectedValue(new Error('no canvas'));
    const user = open();
    await ready();
    await openByKey(user, t('workflowEditor.flow.export'));
    await user.click(
      await screen.findByRole('menuitem', { name: t('workflowEditor.flow.exportPng') }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      t('workflowEditor.flow.exportFailed'),
    );
    expect(text()).toBe(TEXT);
  });
});

describe('the commands and the history — plan 40, B-17, B-18', () => {
  it('puts the commands in the palette while the editor is open, and takes them out — S-86', async () => {
    open();
    await ready();
    expect(commandRegistry.command('workflowEditor.save')).toBeDefined();
    expect(commandRegistry.bindingOf('workflowEditor.focus')).toMatchObject({
      key: 'F11',
      context: 'workflowEditor',
    });
    // Nothing to undo yet: the command is there, off (S-88).
    expect(commandRegistry.command('workflowEditor.undo')?.when?.()).toBe(false);
  });

  it('turns the drawing and switches the mode from the palette — S-87', async () => {
    open();
    await ready();
    act(() => {
      void commandRegistry.command('workflowEditor.turnDrawing')?.run();
    });
    expect(text()).toContain('$direction: right');
    act(() => {
      void commandRegistry.command('workflowEditor.modeConfig')?.run();
    });
    expect(
      await screen.findByRole('form', { name: t('workflowEditor.config.title') }),
    ).toBeInTheDocument();
  });

  it('opens the assistant, the focus, the modes and the test from the palette — S-87', async () => {
    open();
    await ready();
    await runCommand('assistant');
    expect(screen.getByRole('button', { name: t('workflowEditor.top.assistant') })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await runCommand('focus');
    expect(readEditorLayout('wf-1').focus).toBe(true);
    await runCommand('focus');
    // In the mode Design, the other two are offered, not the one on screen.
    expect(commandRegistry.command('workflowEditor.modeDesign')?.when?.()).toBe(false);
    expect(commandRegistry.command('workflowEditor.modeText')?.when?.()).toBe(true);
    expect(commandRegistry.command('workflowEditor.modeConfig')?.when?.()).toBe(true);
    for (const mode of ['modeText', 'modeConfig', 'modeDesign']) {
      await runCommand(mode);
    }
    await runCommand('test');
    expect(screen.getByRole('button', { name: t('workflowEditor.tab.test') })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('undoes, redoes and corrects from the palette, off when there is nothing to do — S-88', async () => {
    open();
    await ready();
    expect(commandRegistry.command('workflowEditor.fixAll')?.when?.()).toBe(false);
    expect(commandRegistry.command('workflowEditor.redo')?.when?.()).toBe(false);
    await runCommand('turnDrawing');
    expect(commandRegistry.command('workflowEditor.undo')?.when?.()).toBe(true);
    await runCommand('undo');
    expect(text()).toBe(TEXT);
    await runCommand('redo');
    await runCommand('fixAll');
    await runCommand('save');
    await runCommand('saveAndActivate');
  });

  it('exports the drawing from the palette, as SVG and as PNG', async () => {
    const saved = vi.spyOn(files, 'saveFile').mockImplementation(() => undefined);
    vi.spyOn(flowImage, 'svgToPng').mockResolvedValue(new Blob(['png']));
    open();
    await ready();
    await runCommand('exportSvg');
    await runCommand('exportPng');
    await waitFor(() => {
      expect(saved).toHaveBeenCalledWith(expect.any(Blob), 'review-v3.png');
    });
  });

  it('lists each edit and goes back to one of them — S-78, S-80', async () => {
    const user = open();
    await ready();
    await user.click(screen.getByRole('button', { name: t('workflowEditor.flow.toRight') }));
    await user.click(await screen.findByRole('button', { name: t('workflowEditor.flow.toDown') }));
    await openByKey(user, t('workflowEditor.top.history'));

    const entries = await screen.findAllByRole('menuitem');
    expect(entries.map((entry) => entry.textContent)).toEqual([
      t('workflowEditor.history.setLayout'),
      t('workflowEditor.history.setLayout'),
      t('workflowEditor.history.opened'),
    ]);
    await user.click(entries[2] as HTMLElement);
    await waitFor(() => {
      expect(text()).toBe(TEXT);
    });
  });
});
