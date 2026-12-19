import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { WorkflowDryRun, WorkflowIssue } from '@remote-claude/contracts';

import { useAuthStore } from '@/features/auth';
import type { CodeEditorEngine, TemplateCompleter } from '@/features/editor';
import { setCanvasLoader } from '@/features/workflow-flow';
import type { WorkflowGraphViewProps } from '@/features/workflow-flow';
import { WorkflowEditor } from '@/features/workflow-editor';
import { DraftBanner } from '@/features/workflow-editor/components/DraftBanner';
import { useTemplateCompletion } from '@/features/workflow-editor/hooks/useTemplateCompletion';
import {
  DRAFT_PAUSE_MS,
  useWorkflowDraft,
} from '@/features/workflow-editor/hooks/useWorkflowDraft';
import type { DraftControl } from '@/features/workflow-editor/hooks/useWorkflowDraft';
import { draftKey } from '@/features/workflow-editor/lib/workflow-draft';
import type { DraftStorage } from '@/features/workflow-editor/lib/workflow-draft';
import {
  forgetWorkflowModels,
  textOfWorkflow,
} from '@/features/workflow-editor/lib/workflow-models';
import { providers, render, translator } from '../../../support/render';
import { aDetail, aVersion } from '../../../support/workflow-definitions';
import {
  EDITED_TEXT,
  aValidation,
  anAction,
  anEditorBackend,
} from '../../../support/workflow-editor';
import type { EditorAnswer } from '../../../support/workflow-editor';
import { aGraph, aNode, anEdge } from '../../../support/workflow-graph';

const t = translator('en');

/** A canvas a test drives: the nodes, their menus, and what it stands out. */
function FakeCanvas(props: WorkflowGraphViewProps): React.JSX.Element {
  return (
    <div role="group" aria-label={props.label}>
      {props.graph.nodes.flatMap((node) =>
        (props.editing?.menuOf(node.id) ?? []).map((item) => {
          const name = [node.id, item.label].join(': ');
          return (
            <button key={`${node.id}:${item.key}`} type="button" onClick={item.onSelect}>
              {name}
            </button>
          );
        }),
      )}
      <p data-testid="simulated">{[...(props.simulated ?? [])].join(',')}</p>
    </div>
  );
}

const TEXT = `${EDITED_TEXT}  tell:\n    action: notify\n    message: done\n`;
const GRAPH = aGraph(
  [
    aNode('review', 'session', { x: 0, y: 0 }, { action: 'session.start', capabilities: [] }),
    aNode('tell', 'notify', { x: 0, y: 100 }, { action: 'notify' }),
  ],
  [anEdge('review', 'tell')],
);

const WARNING: WorkflowIssue = {
  path: 'steps.review',
  line: 6,
  column: 3,
  messageKey: 'workflow.warning.failureUnhandled',
  params: { step: 'review' },
};

const UNREACHABLE: WorkflowIssue = {
  path: 'steps.tell',
  line: 11,
  column: 3,
  messageKey: 'workflow.error.unreachable',
  params: { step: 'tell' },
  fix: { kind: 'removeStep', path: 'steps', field: 'tell', value: null },
};

const TESTED: WorkflowDryRun = {
  status: 'finished',
  path: [
    {
      index: 0,
      step: 'review',
      action: 'session.start',
      loop: null,
      item: null,
      label: null,
      visit: 1,
      prompt: null,
      next: '$fail',
      decidedBy: 'flow',
      errors: [],
      simulated: true,
      remediation: null,
    },
  ],
  pending: null,
  end: 'fail',
  reason: 'review',
  edges: [],
  batches: [],
};

afterEach(() => {
  forgetWorkflowModels();
  setCanvasLoader();
  globalThis.localStorage.clear();
  useAuthStore.setState({ status: 'unknown', session: null });
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function open(
  answer?: EditorAnswer,
  validation = aValidation(GRAPH),
  check: Parameters<typeof aVersion>[2] = {},
) {
  setCanvasLoader(() => Promise.resolve(FakeCanvas));
  const workflow = aDetail(
    'wf-1',
    { ...aVersion(3, TEXT, check), graph: GRAPH },
    { name: 'review' },
  );
  const backend = anEditorBackend({
    details: { 'wf-1': workflow },
    actions: [anAction('session.start'), anAction('notify', { node: 'notify' })],
    validate: () => Promise.resolve(validation),
    ...(answer === undefined ? {} : { answer }),
  });
  render(<WorkflowEditor workflowId="wf-1" onBack={vi.fn()} />);
  return { ...backend, user: userEvent.setup() };
}

describe('the test from the menu of a node — plan 42, B-11', () => {
  it('tests from the step, and simulates its failure, marking it on the drawing — S-70, S-71, S-72', async () => {
    const { calls, user } = open((_verb, path) =>
      path === '/workflows/wf-1/dry-run' ? Promise.resolve(TESTED) : undefined,
    );
    await user.click(
      await screen.findByRole('button', { name: `review: ${t('workflowEditor.test.fromHere')}` }),
    );
    await user.click(
      screen.getByRole('button', { name: `tell: ${t('workflowEditor.test.failHere')}` }),
    );

    const asked = calls.filter((call) => call.path === '/workflows/wf-1/dry-run');
    expect(asked.map((call) => call.body)).toEqual([
      expect.objectContaining({ from: 'review', failures: [] }),
      expect.objectContaining({ from: 'review', failures: ['tell'] }),
    ]);
    await waitFor(() => {
      expect(screen.getByTestId('simulated')).toHaveTextContent('review');
    });
    expect(
      await screen.findByRole('region', { name: t('workflowEditor.test.title') }),
    ).toBeVisible();
  });
});

describe('the warnings of good practice in the editor — plan 42, B-14', () => {
  it('lists them under the errors, says "Valid" with them, and ignores one for the session — S-90, S-92', async () => {
    const { user } = open(undefined, aValidation(GRAPH, { warnings: [WARNING] }), {
      warnings: [WARNING],
    });
    const panel = await screen.findByRole('region', { name: t('workflowEditor.problems.title') });

    expect(
      within(panel).getByText(t('workflowEditor.problems.warnings', { count: 1 })),
    ).toBeVisible();
    expect(
      within(panel).getByText(t('workflow.warning.failureUnhandled', { step: 'review' })),
    ).toBeVisible();
    expect(
      screen.getByRole('button', { name: t('workflowEditor.top.validWarnings', { count: 1 }) }),
    ).toBeVisible();

    await user.click(
      within(panel).getByRole('button', { name: t('workflowEditor.problems.ignore') }),
    );
    expect(screen.queryByRole('region', { name: t('workflowEditor.problems.title') })).toBeNull();
    expect(screen.getByRole('button', { name: t('workflowEditor.top.valid') })).toBeVisible();
  });

  it('corrects a warning that carries its correction, in the text — S-91', async () => {
    const loop: WorkflowIssue = {
      ...WARNING,
      messageKey: 'workflow.warning.loopUnbounded',
      fix: { kind: 'addField', path: 'steps.review', field: 'maxIterations', value: '10' },
    };
    const { user } = open(undefined, aValidation(GRAPH, { warnings: [loop] }), {
      warnings: [loop],
    });
    const panel = await screen.findByRole('region', { name: t('workflowEditor.problems.title') });
    await waitFor(() => {
      expect(
        within(panel).getByRole('button', { name: t('workflowEditor.problems.fix') }),
      ).toBeEnabled();
    });
    await user.click(within(panel).getByRole('button', { name: t('workflowEditor.problems.fix') }));

    await waitFor(() => {
      expect(textOfWorkflow('wf-1')).toContain('maxIterations: 10');
    });
  });

  it('asks before the correction that removes a step nobody reaches — D-20', async () => {
    const { user } = open(undefined, aValidation(GRAPH, { valid: false, errors: [UNREACHABLE] }), {
      valid: false,
      errors: [UNREACHABLE],
    });
    const panel = await screen.findByRole('region', { name: t('workflowEditor.problems.title') });
    await user.click(within(panel).getByRole('button', { name: t('workflowEditor.problems.fix') }));
    const dialog = await screen.findByRole('dialog', {
      name: t('workflowEditor.problems.removeTitle', { step: 'tell' }),
    });
    await user.click(
      within(dialog).getByRole('button', { name: t('workflowEditor.problems.removeKeep') }),
    );
    expect(screen.queryByRole('dialog')).toBeNull();

    await user.click(within(panel).getByRole('button', { name: t('workflowEditor.problems.fix') }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: t('workflowEditor.problems.removeConfirm'),
      }),
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

/** A storage in memory the hook is given. */
function memory(): DraftStorage & { readonly map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    get length() {
      return map.size;
    },
    key: (index) => [...map.keys()][index] ?? null,
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

function signIn(): void {
  useAuthStore.setState({
    status: 'authenticated',
    session: { accessToken: 'a', userId: 'ana', expiresAt: Date.now() + 60_000, idToken: null },
  });
}

describe('the draft of the editor — plan 42, B-13', () => {
  it('keeps the text after 2 s of rest while it is not saved, and forgets it once saved — S-82', async () => {
    vi.useFakeTimers();
    signIn();
    const storage = memory();
    const reader = () => storage;
    const { rerender } = renderHook(
      ({ text, dirty }) => useWorkflowDraft('wf-1', text, dirty, 3, reader),
      { initialProps: { text: 'saved', dirty: false }, wrapper: providers() },
    );
    rerender({ text: 'edited', dirty: true });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(DRAFT_PAUSE_MS - 1);
    });
    expect(storage.map.size).toBe(0);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(JSON.parse(storage.map.get(draftKey('ana', 'wf-1')) as string)).toMatchObject({
      text: 'edited',
      baseVersion: 3,
    });

    rerender({ text: 'edited', dirty: false });
    expect(storage.map.size).toBe(0);
  });

  it('offers a draft on opening, stale over another version, and recovers or discards it — S-83…S-85', () => {
    signIn();
    const storage = memory();
    storage.setItem(
      draftKey('ana', 'wf-1'),
      JSON.stringify({ text: 'kept', baseVersion: 2, savedAt: Date.now() }),
    );
    const reader = () => storage;
    const { result } = renderHook(() => useWorkflowDraft('wf-1', 'saved', false, 3, reader), {
      wrapper: providers(),
    });

    expect(result.current.offered?.text).toBe('kept');
    expect(result.current.stale).toBe(true);
    let recovered: string | null = null;
    act(() => {
      recovered = result.current.recover();
    });
    expect(recovered).toBe('kept');
    expect(result.current.offered).toBeNull();

    const again = renderHook(() => useWorkflowDraft('wf-1', 'saved', false, 2, reader), {
      wrapper: providers(),
    });
    expect(again.result.current.stale).toBe(false);
    act(() => {
      again.result.current.discard();
    });
    expect(storage.map.size).toBe(0);
  });

  it('offers nothing when the draft says the text on screen, or nobody is signed in', () => {
    const storage = memory();
    storage.setItem(
      draftKey('ana', 'wf-1'),
      JSON.stringify({ text: 'same', baseVersion: 3, savedAt: Date.now() }),
    );
    const reader = () => storage;
    const out = renderHook(() => useWorkflowDraft('wf-1', 'same', false, 3, reader), {
      wrapper: providers(),
    });
    expect(out.result.current.offered).toBeNull();
    signIn();
    const same = renderHook(() => useWorkflowDraft('wf-1', 'same', false, 3, reader), {
      wrapper: providers(),
    });
    expect(same.result.current.offered).toBeNull();
  });

  it('says once that the browser keeps no drafts, and goes on — S-88', async () => {
    vi.useFakeTimers();
    signIn();
    const refusing = (): DraftStorage => {
      throw new Error('blocked');
    };
    const { result, rerender } = renderHook(
      ({ text }) => useWorkflowDraft('wf-1', text, true, 3, refusing),
      { initialProps: { text: 'a' }, wrapper: providers() },
    );
    expect(result.current.unavailable).toBe(true);
    rerender({ text: 'b' });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(DRAFT_PAUSE_MS);
    });
    expect(result.current.unavailable).toBe(true);
  });

  it('shows the offer with its differences, and the refusal of the storage once', async () => {
    const onRecover = vi.fn();
    const draft: DraftControl = {
      offered: { text: 'kept', baseVersion: 2, savedAt: Date.now() },
      stale: true,
      unavailable: false,
      recover: vi.fn(() => 'kept'),
      discard: vi.fn(),
    };
    const { rerender } = render(<DraftBanner draft={draft} text="now" onRecover={onRecover} />);
    const user = userEvent.setup();
    expect(screen.getByText(t('workflowEditor.draft.stale', { version: 2 }))).toBeVisible();
    await user.click(screen.getByRole('button', { name: t('workflowEditor.draft.changes') }));
    expect(
      screen.getByRole('button', { name: t('workflowEditor.draft.hideChanges') }),
    ).toHaveAttribute('aria-expanded', 'true');
    await user.click(screen.getByRole('button', { name: t('workflowEditor.draft.recover') }));
    expect(onRecover).toHaveBeenCalledWith('kept');
    await user.click(screen.getByRole('button', { name: t('workflowEditor.draft.discard') }));
    expect(draft.discard).toHaveBeenCalled();

    rerender(
      <DraftBanner
        draft={{ ...draft, offered: null, unavailable: true }}
        text="now"
        onRecover={onRecover}
      />,
    );
    await user.click(screen.getByRole('button', { name: t('workflowEditor.draft.understood') }));
    expect(screen.queryByText(t('workflowEditor.draft.unavailable'))).toBeNull();
    rerender(
      <DraftBanner
        draft={{ ...draft, offered: null, unavailable: false }}
        text="now"
        onRecover={onRecover}
      />,
    );
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('opens the editor with the draft and puts it in the text on recovering — S-83, S-84', async () => {
    signIn();
    globalThis.localStorage.setItem(
      draftKey('ana', 'wf-1'),
      JSON.stringify({ text: `${TEXT}# more\n`, baseVersion: 3, savedAt: Date.now() }),
    );
    const { user } = open();
    await user.click(
      await screen.findByRole('button', { name: t('workflowEditor.draft.recover') }),
    );
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: t('workflowEditor.draft.recover') })).toBeNull();
    });
  });
});

describe('the completion of a template in the text — plan 42, B-10', () => {
  it('offers the scope of the step of the cursor, and nothing it could not read — S-66, S-68', async () => {
    let completer: TemplateCompleter | null = null;
    const engine = {
      kind: 'monaco',
      completeTemplates: (_suffix: string, given: TemplateCompleter | null) => {
        completer = given;
      },
    } as unknown as CodeEditorEngine;
    const graph = aGraph(
      [{ ...aNode('review', 'session', { x: 0, y: 0 }), lines: { start: 6, end: 9 } }],
      [],
    );
    const backend = anEditorBackend({
      answer: (_, path, body) =>
        path === '/workflows/scope'
          ? (body as { step: string | null }).step === null
            ? Promise.reject(new Error('down'))
            : Promise.resolve({
                step: 'review',
                sketch: false,
                items: [
                  {
                    expression: 'run.id',
                    group: 'run',
                    type: 'text',
                    description: null,
                    messageKey: 'workflow.scope.runId',
                    example: null,
                    step: null,
                  },
                ],
              })
          : undefined,
    });
    const { unmount } = renderHook(() => useTemplateCompletion(engine, graph), {
      wrapper: providers(),
    });

    const inside = await (completer as unknown as TemplateCompleter)('text', 7);
    expect(inside).toEqual([
      { label: 'run.id', detail: 'text', documentation: t('workflow.scope.runId') },
    ]);
    expect(backend.calls.at(-1)?.body).toEqual({ yaml: 'text', step: 'review' });
    expect(await (completer as unknown as TemplateCompleter)('text', 1)).toEqual([]);
    unmount();
    expect(completer).toBeNull();
  });
});
