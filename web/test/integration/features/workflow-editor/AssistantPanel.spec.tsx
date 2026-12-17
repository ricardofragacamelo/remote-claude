import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import { BuilderComposer } from '@/features/workflow-editor/components/BuilderComposer';
import { api } from '@/shared/api/api';
import { AppError } from '@/shared/api/errors';
import { DEFAULTS, MODELS } from '../../../support/claude-settings';
import { anEngineList } from '../../../support/engines';
import { NO_AGENT } from '@/features/workflow-editor/lib/workflow-agent';
import { render, translator } from '../../../support/render';
import {
  aBuilder,
  aBuilderTurn,
  aConversation,
  aDocument,
  aSetup,
  Panel,
} from '../../../support/workflow-builder';
import { aGraph, aNode } from '../../../support/workflow-graph';

const t = translator('en');
const TEXT = 'name: review\nsteps:\n  a:\n    action: notify\n';
const FILES = ['docs/plan.md', 'docs/notes.md', 'a.ts', 'b.ts', 'c.ts', 'd.ts'];

let asked: string[] = [];

beforeEach(() => {
  asked = [];
  vi.spyOn(api, 'get').mockImplementation((path: string) => {
    if (path === '/engines') {
      return Promise.resolve(anEngineList()) as never;
    }
    if (path.startsWith('/search/files?')) {
      const search = new URLSearchParams(path.slice(path.indexOf('?') + 1));
      asked.push(`${search.get('folder') ?? ''} ${search.get('kinds') ?? ''}`);
      const query = search.get('query') ?? '';
      return Promise.resolve({
        entries: FILES.filter((file) => file.includes(query)).map((file) => ({
          path: file,
          kind: 'file',
          positions: [],
        })),
        truncated: null,
      }) as never;
    }
    if (path === '/workspaces/open-folders') {
      return Promise.resolve({ folders: [{ path: '/srv/app' }] }) as never;
    }
    if (path.includes('/models')) {
      return Promise.resolve({ models: MODELS }) as never;
    }
    if (path.includes('/defaults')) {
      return Promise.resolve(DEFAULTS) as never;
    }
    return Promise.resolve({ folders: [] }) as never;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

const asks = () => screen.queryByRole('region', { name: t('workflowEditor.ask.title') });
const box = () => screen.getByRole('textbox', { name: t('workflowEditor.builder.prompt') });
const chips = () => screen.getByRole('list', { name: t('workflowEditor.ask.chips') });

describe('the requests made ready — plan 41, B-09', () => {
  it('show while nothing is answered, and go away while it is — S-53', () => {
    const props = { setup: aSetup(), document: aDocument(TEXT) };
    const { rerender } = render(
      <Panel {...props} builder={aBuilder({ conversation: aConversation() })} />,
    );
    expect(within(asks() as HTMLElement).getAllByRole('button')).toHaveLength(4);

    rerender(
      <Panel
        {...props}
        builder={aBuilder({ conversation: aConversation({ state: 'thinking' }) })}
      />,
    );
    expect(asks()).toBeNull();
    rerender(
      <Panel {...props} builder={aBuilder({ conversation: aConversation(), sending: true })} />,
    );
    expect(asks()).toBeNull();
    rerender(
      <Panel {...props} builder={aBuilder({ conversation: aConversation({ state: 'ended' }) })} />,
    );
    expect(asks()).toBeNull();
  });

  it('send their intent with the words of the person’s language — S-54', async () => {
    const builder = aBuilder({ conversation: aConversation() });
    render(<Panel builder={builder} setup={aSetup()} document={aDocument(TEXT)} />, 'pt-BR');
    const pt = translator('pt-BR');
    await userEvent.click(screen.getByRole('button', { name: pt('workflowEditor.ask.explain') }));
    await userEvent.click(screen.getByRole('button', { name: pt('workflowEditor.ask.tests') }));
    expect(builder.send.mock.calls).toEqual([
      [{ prompt: pt('workflowEditor.ask.explainPrompt'), intent: 'explain' }, TEXT],
      [{ prompt: pt('workflowEditor.ask.testsPrompt'), intent: 'build' }, TEXT],
    ]);
  });

  it('open the conversation first when there is none, and wait for a folder — S-55', async () => {
    const builder = aBuilder();
    const { rerender } = render(
      <Panel builder={builder} setup={aSetup()} document={aDocument(TEXT)} />,
    );
    const review = () => screen.getByRole('button', { name: t('workflowEditor.ask.review') });
    expect(review()).toBeDisabled();
    rerender(
      <Panel builder={builder} setup={aSetup({ folder: '/srv/app' })} document={aDocument(TEXT)} />,
    );
    await userEvent.click(review());
    expect(builder.start).toHaveBeenCalledWith('/srv/app', NO_AGENT, {
      first: {
        ask: { prompt: t('workflowEditor.ask.reviewPrompt'), intent: 'review' },
        yaml: TEXT,
      },
    });
  });

  it('start about the run that failed when the conversation is of one — S-100', async () => {
    const builder = aBuilder({
      error: new AppError(
        'WORKFLOW_BUILDER_FOLDER_NEEDED',
        'workflow.error.builderFolderNeeded',
        't',
      ),
    });
    const first = { prompt: 'why?' };
    render(
      <Panel
        builder={builder}
        setup={aSetup({ folder: '/srv/app' })}
        document={aDocument(TEXT)}
        about={{ runId: 'r1', first }}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent(t('workflow.error.builderFolderNeeded'));
    await userEvent.click(screen.getByRole('button', { name: t('workflowEditor.builder.start') }));
    expect(builder.start).toHaveBeenCalledWith('/srv/app', NO_AGENT, {
      purpose: 'diagnose',
      runId: 'r1',
      first: { ask: first, yaml: TEXT },
    });
  });
});

describe('what came of a request — plan 41, B-13, B-15', () => {
  const answered = (more: Parameters<typeof aBuilderTurn>[0]) =>
    aBuilder({ conversation: aConversation({ turns: [aBuilderTurn(more)] }) });

  it('offers an explanation as the description, and asks for it only then — S-83, S-101', async () => {
    const builder = answered({ intent: 'explain', reply: 'It tells the team.' });
    render(<Panel builder={builder} setup={aSetup()} document={aDocument(TEXT)} />);
    expect(screen.getByText('It tells the team.')).toBeVisible();
    expect(builder.send).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: t('workflowEditor.describe.use') }));
    expect(builder.send).toHaveBeenCalledWith(
      { prompt: t('workflowEditor.describe.prompt'), intent: 'describe' },
      TEXT,
    );
  });

  it('shows the two descriptions of a proposal that only describes — S-85', () => {
    render(
      <Panel
        builder={answered({
          intent: 'describe',
          proposal: {
            yaml: `description: "What it does"\n${TEXT}`,
            valid: true,
            errors: [],
            rounds: 0,
            graph: null,
          },
        })}
        setup={aSetup()}
        document={aDocument(TEXT)}
      />,
    );
    const card = screen.getByRole('article', { name: t('workflowEditor.builder.proposal') });
    expect(card).toHaveTextContent(t('workflowEditor.describe.title'));
    expect(card).toHaveTextContent(t('workflowEditor.describe.empty'));
    expect(card).toHaveTextContent('What it does');
  });

  it('lists what a review found, the worst first, and leads to the step — S-73, S-27', async () => {
    const onSeeStep = vi.fn();
    const { rerender } = render(
      <Panel
        builder={answered({
          intent: 'review',
          findings: [
            { severity: 'low', step: null, text: 'the cost' },
            { severity: 'high', step: 'a', text: 'a loop' },
          ],
        })}
        setup={aSetup()}
        document={aDocument(TEXT)}
        onSeeStep={onSeeStep}
      />,
    );
    const groups = screen
      .getAllByRole('heading', { level: 4 })
      .map((heading) => heading.textContent);
    // The worst first; the ready-made requests stay offered under what the review found.
    expect(groups).toEqual([
      t('workflowEditor.findings.high', { count: 1 }),
      t('workflowEditor.findings.low', { count: 1 }),
      t('workflowEditor.ask.title'),
    ]);
    await userEvent.click(
      screen.getByRole('button', { name: t('workflowEditor.findings.seeStep', { step: 'a' }) }),
    );
    expect(onSeeStep).toHaveBeenCalledWith('a');

    rerender(
      <Panel
        builder={answered({ intent: 'review', findings: undefined as never })}
        setup={aSetup()}
        document={aDocument(TEXT)}
      />,
    );
    expect(screen.getByText(t('workflowEditor.findings.none'))).toBeVisible();
  });

  it('opens the preview from the card, and says when there is nothing to see — S-47', async () => {
    const proposal = (yaml: string) => ({
      yaml,
      valid: true,
      errors: [],
      rounds: 0,
      graph: aGraph([aNode('a', 'notify')], []),
    });
    const graph = aGraph([aNode('a', 'notify')], []);
    const { rerender } = render(
      <Panel
        builder={answered({ proposal: proposal(TEXT.replace('notify', 'email')) })}
        setup={aSetup()}
        document={aDocument(TEXT)}
        graph={graph}
      />,
    );
    const see = screen.getByRole('button', { name: t('workflowEditor.preview.see') });
    await userEvent.click(see);
    expect(see).toHaveAttribute('aria-pressed', 'true');

    rerender(
      <Panel
        builder={answered({ proposal: proposal(`# a comment\n${TEXT}`) })}
        setup={aSetup()}
        document={aDocument(TEXT)}
        graph={graph}
      />,
    );
    expect(screen.queryByRole('button', { name: t('workflowEditor.preview.see') })).toBeNull();
    expect(screen.getByText(t('workflowEditor.preview.none'))).toBeVisible();
  });

  it('says what to know of the conversation, and that one is being opened — S-79', () => {
    const props = { setup: aSetup(), document: aDocument(TEXT) };
    const { rerender } = render(
      <Panel
        {...props}
        builder={aBuilder({ conversation: aConversation() })}
        note="Other version"
      />,
    );
    expect(screen.getByText('Other version')).toBeVisible();
    rerender(<Panel {...props} builder={aBuilder({ loading: true })} />);
    expect(screen.getByRole('status')).toHaveTextContent(t('workflowEditor.builder.loading'));
  });
});

describe('the files and the step of a request — plan 41, B-10, B-11', () => {
  const composer = (more: Partial<Parameters<typeof BuilderComposer>[0]> = {}) => {
    const onSend = vi.fn();
    const view = render(
      <BuilderComposer disabled={false} onSend={onSend} folder="/srv/app" {...more} />,
    );
    return { ...view, onSend, user: userEvent.setup() };
  };
  const option = (name: string) => screen.findByRole('option', { name: new RegExp(name) });

  it('lists the files of the folder at an `@`, and makes a chip of the one chosen — S-61', async () => {
    const { onSend, user } = composer();
    await user.type(box(), 'read @plan');
    expect(await option('docs/plan.md')).toBeVisible();
    expect(asked.every((each) => each === '/srv/app file')).toBe(true);
    await user.keyboard('{Enter}');
    expect(onSend).not.toHaveBeenCalled();
    expect(box()).toHaveValue('read ');
    expect(chips()).toHaveTextContent('docs/plan.md');

    await user.type(box(), 'it{Enter}');
    expect(onSend).toHaveBeenCalledWith({ prompt: 'read it', attachments: ['docs/plan.md'] });
    expect(screen.queryByRole('list', { name: t('workflowEditor.ask.chips') })).toBeNull();
  });

  it('keeps one chip of a file mentioned twice, and takes it off — S-64', async () => {
    const { user } = composer();
    for (let time = 0; time < 2; time += 1) {
      await user.type(box(), '@plan');
      await user.click(await option('docs/plan.md'));
    }
    expect(within(chips()).getAllByRole('listitem')).toHaveLength(1);
    await user.click(
      screen.getByRole('button', {
        name: t('workflowEditor.ask.fileOff', { file: 'docs/plan.md' }),
      }),
    );
    expect(screen.queryByRole('list', { name: t('workflowEditor.ask.chips') })).toBeNull();
  });

  it('stops listing at five files, saying why — S-62', async () => {
    const { user } = composer({
      draft: { text: '', nonce: 1, attachments: FILES.slice(0, 5) },
    });
    expect(screen.getByText(t('workflowEditor.ask.filesFull', { max: 5 }))).toBeVisible();
    await user.type(box(), '@plan');
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('moves in the list with the arrows, closes it with Esc, and puts the cursor where it was', async () => {
    const { user } = composer();
    await user.type(box(), 'see  here');
    const area = box() as HTMLTextAreaElement;
    await user.type(area, '@docs', { initialSelectionStart: 4, initialSelectionEnd: 4 });
    await option('docs/notes.md');
    await user.keyboard('{ArrowDown}');
    await waitFor(() => {
      expect(screen.getByRole('option', { selected: true })).toHaveTextContent('docs/notes.md');
    });
    await user.keyboard('{Tab}');
    expect(area).toHaveValue('see  here');
    expect(area.selectionStart).toBe(4);

    await user.type(box(), ' @a');
    await screen.findByRole('listbox');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('lists nothing where there is no folder', async () => {
    const { user } = composer({ folder: '' });
    await user.type(box(), '@plan');
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('carries the step, takes it off with a click, and says one that is gone — S-58, S-60', async () => {
    const set = vi.fn();
    const { onSend, user, rerender } = composer({ focus: { step: 'a', goneStep: null, set } });
    await user.type(box(), 'why?{Enter}');
    expect(onSend).toHaveBeenCalledWith({ prompt: 'why?', focus: 'a' });
    expect(set).toHaveBeenCalledWith(null);
    set.mockClear();
    await user.click(
      screen.getByRole('button', { name: t('workflowEditor.ask.stepOff', { step: 'a' }) }),
    );
    expect(set).toHaveBeenCalledWith(null);

    rerender(
      <BuilderComposer
        disabled={false}
        onSend={onSend}
        focus={{ step: null, goneStep: 'a', set }}
      />,
    );
    expect(screen.getByText(t('workflowEditor.ask.stepGone', { step: 'a' }))).toBeVisible();
  });

  it('gives back the request the backend refused, with its step and files, and says why — S-63', () => {
    const set = vi.fn();
    render(
      <Panel
        builder={aBuilder({
          conversation: aConversation(),
          error: new AppError(
            'WORKFLOW_BUILDER_ATTACHMENT_TOO_LARGE',
            'workflow.error.attachmentTooLarge',
            't',
            { file: 'a.ts', limit: 64 },
          ),
          refused: { ask: { prompt: 'read it', focus: 'a', attachments: ['a.ts'] }, nonce: 2 },
        })}
        setup={aSetup()}
        document={aDocument(TEXT)}
        draft={{ text: 'older', nonce: 1 }}
        focus={{ step: null, goneStep: null, set }}
      />,
    );
    expect(set).toHaveBeenCalledWith('a');
    expect(box()).toHaveValue('read it');
    expect(chips()).toHaveTextContent('a.ts');
    expect(screen.getByRole('alert')).toHaveTextContent(
      t('workflow.error.attachmentTooLarge', { file: 'a.ts', limit: 64 }),
    );
  });

  it('passes the axe with its chips and its list open — S-65', async () => {
    const { container, user } = composer({
      focus: { step: 'a', goneStep: null, set: vi.fn() },
      draft: { text: '', nonce: 1, attachments: ['a.ts'] },
    });
    await user.type(box(), '@plan');
    await option('docs/plan.md');
    expect(await axe(container)).toHaveNoViolations();
  });
});
