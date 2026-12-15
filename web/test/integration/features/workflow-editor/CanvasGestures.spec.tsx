import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { parse } from 'yaml';
import type { WorkflowGraphEdge } from '@remote-claude/contracts';

import { commandRegistry } from '@/features/commands';
import { setCanvasLoader } from '@/features/workflow-flow';
import type { WorkflowGraphViewProps } from '@/features/workflow-flow';
import { WorkflowEditor } from '@/features/workflow-editor';
import { canvasCommands } from '@/features/workflow-editor/hooks/useCanvasEditing';
import {
  forgetWorkflowModels,
  textOfWorkflow,
} from '@/features/workflow-editor/lib/workflow-models';
import { DropdownMenu } from '@/shared/components/ui/dropdown-menu';
import { render, translator } from '../../../support/render';
import { aDetail, aVersion } from '../../../support/workflow-definitions';
import { aValidation, anAction, anEditorBackend } from '../../../support/workflow-editor';
import { aGraph, aNode, anEdge } from '../../../support/workflow-graph';

const t = translator('en');

const TEXT = [
  '# kept by every gesture',
  'format: remote-claude/workflow@1',
  'name: review',
  'trigger: { on: manual }',
  'steps:',
  '  first:',
  '    action: notify',
  '    message: one',
  '  second:',
  '    action: notify',
  '    message: two',
  '  third:',
  '    action: notify',
  '    message: three',
  '',
].join('\n');

const LINK = anEdge('first', 'second');

const GRAPH = aGraph(
  [
    aNode('first', 'notify', { x: 0, y: 0 }, { action: 'notify' }),
    aNode('second', 'notify', { x: 0, y: 100 }, { action: 'notify' }),
    aNode('third', 'notify', { x: 0, y: 200 }, { action: 'notify' }),
  ],
  [LINK, anEdge('second', 'third')],
);

/** The words of the buttons of the fake canvas — what the tests press. */
const FAKE = {
  closeSearch: 'close the search',
  one: 'choose one',
  giveUp: 'give the rename up',
  rename: 'rename first',
  taken: 'rename first as second',
  two: 'choose two',
  apart: 'choose apart',
  note: 'add note',
  insert: 'insert on link',
} as const;

/** The words of an item of a node's menu, on the fake canvas. */
const menuWords = (label: string): string => `menu ${label}`;

/** A canvas that hands each gesture of the editing to a button, as the real one hands it to a node. */
function FakeCanvas(props: WorkflowGraphViewProps): React.JSX.Element {
  const editing = props.editing;
  const [inserting, setInserting] = useState<WorkflowGraphEdge | null>(null);
  if (editing === undefined) {
    return <p>{props.label}</p>;
  }
  const chosen = props.selected;
  return (
    <div role="group" aria-label={props.label}>
      {props.graph.nodes.map((node) => (
        <button
          key={node.id}
          type="button"
          onClick={() => {
            props.onSelect(node.id);
          }}
        >
          {node.id}
        </button>
      ))}
      <output aria-label="renaming">{editing.renaming ?? ''}</output>
      <output aria-label="searching">{String(editing.searching)}</output>
      <output aria-label="selection">{[...editing.selection].join(',')}</output>
      {chosen !== null &&
        editing.menuOf(chosen).map((item) => (
          <button key={item.key} type="button" disabled={item.disabled} onClick={item.onSelect}>
            {menuWords(item.label)}
          </button>
        ))}
      <button
        type="button"
        onClick={() => {
          editing.onRenamed('first', 'opening');
        }}
      >
        {FAKE.rename}
      </button>
      <button
        type="button"
        onClick={() => {
          editing.onSelectMany(['second']);
        }}
      >
        {FAKE.one}
      </button>
      <button type="button" onClick={editing.onSearchClose}>
        {FAKE.closeSearch}
      </button>
      <button
        type="button"
        onClick={() => {
          editing.onRenamed('first', null);
        }}
      >
        {FAKE.giveUp}
      </button>
      <button
        type="button"
        onClick={() => {
          editing.onRenamed('first', 'second');
        }}
      >
        {FAKE.taken}
      </button>
      <button
        type="button"
        onClick={() => {
          editing.onSelectMany(['first', 'second']);
        }}
      >
        {FAKE.two}
      </button>
      <button
        type="button"
        onClick={() => {
          editing.onSelectMany(['first', 'third']);
        }}
      >
        {FAKE.apart}
      </button>
      <button
        type="button"
        onClick={() => {
          editing.onNoteAdd(10, 20);
        }}
      >
        {FAKE.note}
      </button>
      <button
        type="button"
        onClick={() => {
          setInserting(LINK);
        }}
      >
        {FAKE.insert}
      </button>
      {inserting !== null && (
        <DropdownMenu open>
          {editing.renderInsert(inserting, () => {
            setInserting(null);
          })}
        </DropdownMenu>
      )}
    </div>
  );
}

afterEach(() => {
  forgetWorkflowModels();
  setCanvasLoader();
  vi.restoreAllMocks();
});

function open({ patterns = false, patternsFail = false } = {}) {
  setCanvasLoader(() => Promise.resolve(FakeCanvas));
  const version = aVersion(3, TEXT);
  anEditorBackend({
    details: { 'wf-1': aDetail('wf-1', { ...version, graph: GRAPH }, { name: 'review' }) },
    actions: [
      anAction('notify', { node: 'notify', starter: 'message: "Something to tell."' }),
      anAction('verify', { node: 'check', starter: 'command: "npm test"' }),
    ],
    validate: () => Promise.resolve(aValidation(GRAPH)),
    ...(patternsFail
      ? {
          answer: (verb: string, path: string) =>
            verb === 'get' && path === '/workflow-patterns'
              ? Promise.reject(new Error('down'))
              : undefined,
        }
      : {}),
    ...(patterns
      ? {
          patterns: [
            {
              id: 'decideAndTell',
              category: 'human',
              titleKey: 'workflowPattern.decideAndTell.title',
              descriptionKey: 'workflowPattern.decideAndTell.description',
              yaml: 'tell:\n  action: notify\n  message: "Decided."\n',
            },
          ],
        }
      : {}),
  });
  render(<WorkflowEditor workflowId="wf-1" onBack={vi.fn()} />);
  return userEvent.setup();
}

const text = (): string => textOfWorkflow('wf-1') ?? '';
const steps = (): string[] => Object.keys((parse(text()) as { steps: object }).steps);

async function ready(): Promise<void> {
  await screen.findByRole('group', {
    name: t('workflowEditor.flow.canvasLabel', { name: 'review' }),
  });
  await waitFor(() => {
    expect(textOfWorkflow('wf-1')).toBe(TEXT);
  });
}

/** The clipboard of the page, for one test. */
function clipboardOf(value: Pick<Clipboard, 'writeText' | 'readText'>): void {
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value });
}

function run(command: string): void {
  act(() => {
    void commandRegistry.command(command)?.run();
  });
}

describe('editing on the canvas, wired to the text — plan 40, F2', () => {
  it('puts a step on a link from its list of actions, chosen after — S-25, S-32', async () => {
    const user = open();
    await ready();
    await user.click(screen.getByRole('button', { name: 'insert on link' }));
    await user.click(await screen.findByRole('menuitem', { name: /verify/i }));

    expect(steps()).toEqual(['first', 'verify', 'second', 'third']);
    expect(text()).toContain('# kept by every gesture');
    await user.click(screen.getByRole('button', { name: t('workflowEditor.top.undo') }));
    expect(text()).toBe(TEXT);
  });

  it('duplicates, renames and removes from the menu of a node — S-33, S-34, S-36', async () => {
    const user = open();
    await ready();
    await user.click(screen.getByRole('button', { name: 'second' }));
    await user.click(
      screen.getByRole('button', { name: `menu ${t('workflowEditor.node.duplicate')}` }),
    );
    expect(steps()).toEqual(['first', 'second', 'second-2', 'third']);

    await user.click(screen.getByRole('button', { name: 'rename first' }));
    expect(steps()[0]).toBe('opening');

    await user.click(screen.getByRole('button', { name: 'third' }));
    await user.click(
      screen.getByRole('button', { name: `menu ${t('workflowEditor.node.remove')}` }),
    );
    expect(steps()).not.toContain('third');
  });

  it('refuses a name taken where the canvas is, the text untouched — S-35', async () => {
    const user = open();
    await ready();
    await user.click(screen.getByRole('button', { name: FAKE.taken }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      t('workflowEditor.refusal.nameTaken'),
    );
    expect(text()).toBe(TEXT);
  });

  it('cuts the chosen steps: copied, and taken out in one edit — S-51', async () => {
    let clipboard = '';
    const user = open();
    clipboardOf({
      writeText: vi.fn((value: string) => {
        clipboard = value;
        return Promise.resolve();
      }),
      readText: vi.fn(() => Promise.resolve(clipboard)),
    });
    await ready();
    await user.click(screen.getByRole('button', { name: FAKE.two }));
    run('workflowEditor.cutSteps');
    await waitFor(() => {
      expect(steps()).toEqual(['third']);
    });
    expect(clipboard).toContain('first:');
  });

  it('runs the shortcuts of the canvas, bound in its own context — S-39', async () => {
    const user = open();
    await ready();
    expect(commandRegistry.bindingOf('workflowEditor.removeSteps')).toMatchObject({
      key: 'Delete',
      context: 'workflowEditor',
    });
    await user.click(screen.getByRole('button', { name: 'first' }));

    run('workflowEditor.renameStep');
    expect(screen.getByRole('status', { name: 'renaming' })).toHaveTextContent('first');
    run('workflowEditor.findStep');
    expect(screen.getByRole('status', { name: 'searching' })).toHaveTextContent('true');
    run('workflowEditor.duplicateStep');
    expect(steps()).toContain('first-2');
    run('workflowEditor.selectAllSteps');
    expect(screen.getByRole('status', { name: 'selection' })).toHaveTextContent(
      'first,second,third',
    );
  });

  it('wraps a run of steps in a group from the inspector, and says why it cannot — S-44, S-45', async () => {
    const user = open();
    await ready();
    await user.click(screen.getByRole('button', { name: 'choose apart' }));
    const apart = screen.getByRole('region', { name: t('workflowEditor.selection.title') });
    expect(
      within(apart).getByRole('button', { name: t('workflowEditor.selection.wrapRepeat') }),
    ).toBeDisabled();
    expect(apart).toHaveTextContent(t('workflowEditor.selection.notRun'));

    await user.click(screen.getByRole('button', { name: 'choose two' }));
    const panel = screen.getByRole('region', { name: t('workflowEditor.selection.title') });
    expect(panel).toHaveTextContent(t('workflowEditor.selection.count', { count: 2 }));
    await user.click(
      within(panel).getByRole('button', { name: t('workflowEditor.selection.wrapRepeat') }),
    );
    expect(steps()).toEqual(['repeat', 'third']);
  });

  it('takes several out as one edit — S-46', async () => {
    const user = open();
    await ready();
    await user.click(screen.getByRole('button', { name: 'choose two' }));
    await user.click(
      screen.getByRole('button', { name: t('workflowEditor.selection.remove', { count: 2 }) }),
    );
    expect(steps()).toEqual(['third']);
    await user.click(screen.getByRole('button', { name: t('workflowEditor.top.undo') }));
    expect(text()).toBe(TEXT);
  });

  it('copies to the clipboard and pastes back, renamed — S-47, S-52', async () => {
    let clipboard = '';
    const user = open();
    // After the setup of the events, which puts a clipboard of its own in the page.
    clipboardOf({
      writeText: vi.fn((value: string) => {
        clipboard = value;
        return Promise.resolve();
      }),
      readText: vi.fn(() => Promise.resolve(clipboard)),
    });
    await ready();
    await user.click(screen.getByRole('button', { name: 'choose two' }));
    run('workflowEditor.copySteps');
    await waitFor(() => {
      expect(clipboard).toContain('# remote-claude/workflow-steps@1');
    });

    run('workflowEditor.pasteSteps');
    await waitFor(() => {
      // After the step chosen — the first of the two.
      expect(steps()).toEqual(['first', 'first-2', 'second-2', 'second', 'third']);
    });
  });

  it('says so when the browser refuses the clipboard, the text untouched — S-53', async () => {
    const user = open();
    clipboardOf({
      writeText: vi.fn(() => Promise.reject(new Error('denied'))),
      readText: vi.fn(() => Promise.reject(new Error('denied'))),
    });
    await ready();
    await user.click(screen.getByRole('button', { name: 'first' }));
    run('workflowEditor.copySteps');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      t('workflowEditor.clipboard.refused'),
    );
    expect(text()).toBe(TEXT);
  });

  it('refuses a paste that is not steps, saying why — S-49', async () => {
    open();
    clipboardOf({ writeText: vi.fn(), readText: vi.fn(() => Promise.resolve('just words')) });
    await ready();
    run('workflowEditor.pasteSteps');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      t('workflowEditor.refusal.notSteps'),
    );
    expect(text()).toBe(TEXT);
  });

  it('writes a note in the text — S-58', async () => {
    const user = open();
    await ready();
    await user.click(screen.getByRole('button', { name: 'add note' }));
    expect(text()).toMatch(/\$notes: \[\{ id: note-[a-f0-9]+, x: 10, y: 20, text: "" \}\]/);
  });

  it('inserts a ready-made pattern from its tab of the palette — S-63, S-64', async () => {
    const user = open({ patterns: true });
    await ready();
    await user.click(screen.getByRole('button', { name: 'third' }));
    await user.click(screen.getByRole('button', { name: t('workflowEditor.palette.patterns') }));
    await user.click(
      await screen.findByRole('button', {
        name: new RegExp(t('workflowPattern.decideAndTell.title')),
      }),
    );
    expect(steps()).toEqual(['first', 'second', 'third', 'tell']);
  });

  it('says the patterns did not load, the steps still there — S-65', async () => {
    const user = open({ patternsFail: true });
    await ready();
    await user.click(screen.getByRole('button', { name: t('workflowEditor.palette.patterns') }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      t('workflowEditor.palette.patternsFailed'),
    );
    await user.click(screen.getByRole('button', { name: t('workflowEditor.palette.steps') }));
    expect(
      screen.getByRole('searchbox', { name: t('workflowEditor.palette.search') }),
    ).toBeInTheDocument();
  });
});

describe('the rest of the menu and of the choice — plan 40, B-08, B-09', () => {
  it('adds after a step from the palette, and shows a step in the text', async () => {
    const user = open();
    await ready();
    await user.click(screen.getByRole('button', { name: 'first' }));
    await user.click(
      screen.getByRole('button', { name: menuWords(t('workflowEditor.node.addAfter')) }),
    );
    expect(document.activeElement).toBe(
      screen.getByRole('searchbox', { name: t('workflowEditor.palette.search') }),
    );
    await user.click(
      screen.getByRole('button', { name: menuWords(t('workflowEditor.node.showText')) }),
    );
    expect(screen.getByRole('button', { name: t('workflowEditor.top.modeText') })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('chooses one step from the canvas alone, and gives a rename up', async () => {
    const user = open();
    await ready();
    await user.click(screen.getByRole('button', { name: FAKE.two }));
    await user.click(screen.getByRole('button', { name: FAKE.one }));
    expect(screen.getByRole('status', { name: 'selection' })).toHaveTextContent(/^second$/);

    run('workflowEditor.renameStep');
    expect(screen.getByRole('status', { name: 'renaming' })).toHaveTextContent('second');
    await user.click(screen.getByRole('button', { name: FAKE.giveUp }));
    expect(screen.getByRole('status', { name: 'renaming' })).toHaveTextContent('');
    expect(text()).toBe(TEXT);
  });

  it('renames from the menu, closes the search, and says when a paste found no clipboard', async () => {
    const user = open();
    clipboardOf({
      writeText: vi.fn(() => Promise.resolve()),
      readText: vi.fn(() => Promise.reject(new Error('denied'))),
    });
    await ready();
    await user.click(screen.getByRole('button', { name: 'first' }));
    await user.click(
      screen.getByRole('button', { name: menuWords(t('workflowEditor.node.rename')) }),
    );
    expect(screen.getByRole('status', { name: 'renaming' })).toHaveTextContent('first');

    run('workflowEditor.findStep');
    await user.click(screen.getByRole('button', { name: FAKE.closeSearch }));
    expect(screen.getByRole('status', { name: 'searching' })).toHaveTextContent('false');

    run('workflowEditor.pasteSteps');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      t('workflowEditor.clipboard.refused'),
    );
  });

  it('takes the steps chosen out by the key, and copies nothing with none chosen', async () => {
    const write = vi.fn(() => Promise.resolve());
    const user = open();
    clipboardOf({ writeText: write, readText: vi.fn(() => Promise.resolve('')) });
    await ready();
    run('workflowEditor.copySteps');
    run('workflowEditor.removeSteps');
    expect(write).not.toHaveBeenCalled();
    expect(text()).toBe(TEXT);

    await user.click(screen.getByRole('button', { name: FAKE.two }));
    // Two chosen: the commands of one step do nothing.
    run('workflowEditor.duplicateStep');
    run('workflowEditor.removeSteps');
    expect(steps()).toEqual(['third']);

    await user.click(screen.getByRole('button', { name: 'third' }));
    run('workflowEditor.removeSteps');
    expect(text()).not.toContain('third:');
  });
});

describe('the shortcuts while the text is not ready — plan 40, S-66', () => {
  it('turns off what edits until the text can take it, and what needs a step until one is chosen', () => {
    const noop = (): void => undefined;
    const commands = (ready: boolean, some: boolean, one: string | null) =>
      canvasCommands({
        ready,
        some,
        one: () => one,
        remove: noop,
        duplicate: noop,
        rename: noop,
        find: noop,
        copy: noop,
        paste: noop,
        selectAll: noop,
      });
    const live = (list: ReturnType<typeof commands>) =>
      list.filter((command) => command.when?.() ?? true).map((command) => command.id);

    expect(live(commands(false, true, 'first'))).toEqual([
      'workflowEditor.findStep',
      'workflowEditor.copySteps',
      'workflowEditor.selectAllSteps',
    ]);
    expect(live(commands(true, false, null))).toEqual([
      'workflowEditor.findStep',
      'workflowEditor.pasteSteps',
      'workflowEditor.selectAllSteps',
    ]);
    expect(live(commands(true, true, 'first'))).toHaveLength(8);
  });
});
