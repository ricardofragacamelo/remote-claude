import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import type { WorkflowRunImportPackage } from '@remote-claude/contracts';

import { RetentionNotice, RunPanel, RunsScreen } from '@/features/workflow';
import { RunImportDialog } from '@/features/workflow/components/RunImportDialog';
import * as download from '@/shared/lib/download';
import { AppError } from '@/shared/api/errors';
import { aLiveSocket } from '../../../support/live-socket';
import type { LiveSocket } from '../../../support/live-socket';
import { render, translator } from '../../../support/render';
import {
  aRefusal,
  aRun,
  aRunsBackend,
  aRunStep,
  aRunSummary,
  aStepSession,
  aWorkflowWatch,
} from '../../../support/workflow-runs';
import type { RunsBackendOptions } from '../../../support/workflow-runs';

const t = translator('en');

vi.mock('@/features/auth', async (original) => ({
  ...(await original<typeof import('@/features/auth')>()),
  useAuth: () => ({ isAuthenticated: true }),
}));

const onOpenRun = vi.fn();
const onOpenConversation = vi.fn();
let live: LiveSocket;
let saved: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  live = aLiveSocket();
  live.connect();
  saved = vi.spyOn(download, 'saveFile').mockImplementation(() => undefined);
});

afterEach(() => {
  live.close();
  vi.restoreAllMocks();
  onOpenRun.mockClear();
  onOpenConversation.mockClear();
});

const button = (key: string, params?: Record<string, unknown>) =>
  screen.getByRole('button', { name: t(key, params) });

/** A package the preview reads. */
function aPackage(
  overrides: Partial<NonNullable<WorkflowRunImportPackage['run']>> = {},
): WorkflowRunImportPackage {
  return {
    fileName: 'run.zip',
    refused: null,
    run: {
      originRunId: 'origin-1',
      workflow: { hash: 'sha256:x', name: 'Review', version: 2 },
      status: 'succeeded',
      startedAt: '2026-12-07T10:00:00.000Z',
      finishedAt: '2026-12-07T10:05:00.000Z',
      counts: { steps: 3, decisions: 1, remediations: 0, errors: 0 },
      logs: 2,
      cost: { amount: '0.42', unit: 'usd', budget: null },
      bytes: 2048,
      warnings: [{ code: 'logMissing', params: { log: 'check-1-1' } }],
      existing: null,
      ...overrides,
    },
  };
}

function panel(run = aRun('run-1'), options: RunsBackendOptions = {}) {
  const backend = aRunsBackend({ open: { 'run-1': run }, ...options });
  render(
    <RunPanel runId="run-1" onWatchSession={vi.fn()} onOpenConversation={onOpenConversation} />,
  );
  return backend;
}

describe('exporting a run — plan 33, B-20', () => {
  it('offers the three forms, says what leaves, and saves the one chosen by its name — S-113, S-110', async () => {
    const user = userEvent.setup();
    const backend = panel(aRun('run-1'), { exported: { name: 'Revisão-1.md', body: '# r' } });
    await screen.findByRole('tablist');

    await user.click(button('workflow.runExchange.openExport'));
    const dialog = await screen.findByRole('dialog');
    for (const key of ['Yaml', 'Bundle', 'Md']) {
      expect(within(dialog).getByText(t(`workflow.runExchange.format${key}`))).toBeInTheDocument();
    }
    expect(within(dialog).getByText(t('workflow.runExchange.whatLeaves'))).toBeInTheDocument();
    await user.click(
      within(dialog).getByLabelText(
        new RegExp(t('workflow.runExchange.formatMd').replace(/[()]/g, '.')),
      ),
    );
    await user.click(
      within(dialog).getByRole('button', { name: t('workflow.runExchange.export') }),
    );

    await waitFor(() => {
      expect(saved).toHaveBeenCalledWith(expect.any(Blob), 'Revisão-1.md');
    });
    expect(backend.bytes).toHaveBeenCalledWith('/workflow-runs/run-1/export?format=md');
    expect(await axe(dialog)).toHaveNoViolations();
  });

  it('says the instant leaves for a run in course — S-114', async () => {
    const user = userEvent.setup();
    panel(aRun('run-1', { status: 'running' }));
    await screen.findByRole('tablist');

    await user.click(button('workflow.runExchange.openExport'));

    expect(await screen.findByText(t('workflow.runExchange.inCourse'))).toBeInTheDocument();
  });

  it('says why an export was refused, and saves nothing', async () => {
    const user = userEvent.setup();
    panel(aRun('run-1'), {
      exported: aRefusal('INTERNAL_ERROR', 'workflow.error.runExportUnrecorded'),
    });
    await screen.findByRole('tablist');

    await user.click(button('workflow.runExchange.openExport'));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: t('workflow.runExchange.export'),
      }),
    );

    expect(await screen.findByText(t('workflow.error.runExportUnrecorded'))).toBeInTheDocument();
    expect(saved).not.toHaveBeenCalled();
  });
});

describe('the list: selecting, exporting, importing, the origin — plan 33, B-20…B-22', () => {
  const runs = [
    aRunSummary('run-1', { workflowName: 'Review' }),
    aRunSummary('run-2', { workflowName: 'Deploy', origin: 'imported' }),
  ];

  it('shows "export selected" only with a selection, with its count — S-116, S-115', async () => {
    const user = userEvent.setup();
    aRunsBackend({ runs, exported: { name: 'workflow-runs.zip', body: 'zip' } });
    render(<RunsScreen onOpenRun={onOpenRun} />);
    await screen.findByRole('list', { name: t('workflow.runs.caption') });

    expect(
      screen.queryByRole('button', {
        name: t('workflow.runExchange.exportSelected', { count: 1 }),
      }),
    ).toBeNull();
    await user.click(
      screen.getByRole('checkbox', { name: t('workflow.runExchange.select', { name: 'Review' }) }),
    );
    await user.click(
      screen.getByRole('checkbox', { name: t('workflow.runExchange.select', { name: 'Deploy' }) }),
    );
    await user.click(button('workflow.runExchange.exportSelected', { count: 2 }));

    await waitFor(() => {
      expect(saved).toHaveBeenCalledWith(expect.any(Blob), 'workflow-runs.zip');
    });
  });

  it('above the ceiling suggests selecting fewer, the button off until the selection changes — S-115', async () => {
    const user = userEvent.setup();
    aRunsBackend({
      runs,
      exported: new AppError(
        'WORKFLOW_RUN_EXPORT_TOO_LARGE',
        'workflow.error.runExportTooLarge',
        't',
        {
          limit: 1,
          count: 2,
          bytes: 10,
          maxBytes: 100,
        },
      ),
    });
    render(<RunsScreen onOpenRun={onOpenRun} />);
    await screen.findByRole('list', { name: t('workflow.runs.caption') });

    await user.click(
      screen.getByRole('checkbox', { name: t('workflow.runExchange.select', { name: 'Review' }) }),
    );
    await user.click(
      screen.getByRole('checkbox', { name: t('workflow.runExchange.select', { name: 'Deploy' }) }),
    );
    await user.click(button('workflow.runExchange.exportSelected', { count: 2 }));

    expect(
      await screen.findByText(
        t('workflow.runExchange.tooMany', { limit: 1, count: 2, bytes: 10, maxBytes: 100 }),
      ),
    ).toBeInTheDocument();
    expect(button('workflow.runExchange.exportSelected', { count: 2 })).toBeDisabled();
    await user.click(
      screen.getByRole('checkbox', { name: t('workflow.runExchange.select', { name: 'Deploy' }) }),
    );
    expect(button('workflow.runExchange.exportSelected', { count: 1 })).toBeEnabled();
  });

  it('filters by origin, and marks an imported run — S-126, S-122', async () => {
    const user = userEvent.setup();
    const backend = aRunsBackend({ runs });
    render(<RunsScreen onOpenRun={onOpenRun} />);
    await screen.findByRole('list', { name: t('workflow.runs.caption') });

    const list = screen.getByRole('list', { name: t('workflow.runs.caption') });
    expect(within(list).getByText(t('workflow.runImported.badge'))).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText(t('workflow.runOrigin.label')), 'imported');

    await waitFor(() => {
      expect(backend.listReads().some((path) => path.includes('origin=imported'))).toBe(true);
    });
    expect(screen.queryByRole('button', { name: 'Review' })).toBeNull();
  });

  it('shows a run imported on another screen as it comes in — S-112', async () => {
    const backend = aRunsBackend({ runs: [runs[0] as (typeof runs)[number]] });
    render(<RunsScreen onOpenRun={onOpenRun} />);
    const watch = aWorkflowWatch(live);
    await screen.findByRole('list', { name: t('workflow.runs.caption') });
    await waitFor(() => {
      expect(watch.asked()).toBe(true);
    });
    await watch.watching();
    const before = backend.listReads().length;

    watch.runImported(aRunSummary('run-9', { origin: 'imported' }));

    await waitFor(() => {
      expect(backend.listReads().length).toBeGreaterThan(before);
    });
  });
});

describe('the import from the list — plan 33, B-21', () => {
  it('opens the import, closes it, and opens what it imported', async () => {
    const user = userEvent.setup();
    aRunsBackend({
      runs: [aRunSummary('run-1', { workflowName: 'Review' })],
      imports: {
        preview: { packages: [aPackage()] },
        result: { results: [{ fileName: 'run.zip', created: { runId: 'run-7' }, refused: null }] },
      },
    });
    render(<RunsScreen onOpenRun={onOpenRun} />);
    await screen.findByRole('list', { name: t('workflow.runs.caption') });

    await user.click(button('workflow.runImport.open'));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: t('workflow.runImport.close'),
      }),
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(button('workflow.runImport.open'));
    const dialog = await screen.findByRole('dialog');
    const drop = within(dialog).getByText(t('workflow.runImport.file'));
    fireEvent.drop(drop, { dataTransfer: { files: [] } });
    expect(
      within(dialog).getByRole('button', { name: t('workflow.runImport.preview') }),
    ).toBeDisabled();
    fireEvent.drop(drop, { dataTransfer: { files: [new File(['PK'], 'run.zip')] } });
    await user.click(within(dialog).getByRole('button', { name: t('workflow.runImport.preview') }));
    await user.click(
      await within(dialog).findByRole('button', { name: t('workflow.runImport.confirm') }),
    );
    await user.click(
      await within(dialog).findByRole('button', { name: t('workflow.runImport.openImported') }),
    );

    expect(onOpenRun).toHaveBeenCalledWith('run-7');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('importing runs — plan 33, B-21', () => {
  const file = new File(['PK'], 'run.zip', { type: 'application/zip' });

  function dialog(options: NonNullable<RunsBackendOptions['imports']>) {
    const backend = aRunsBackend({ imports: options });
    render(<RunImportDialog onClose={vi.fn()} onOpenRun={onOpenRun} />);
    return backend;
  }

  it('previews, confirms with the same file, and opens what came in — S-117, S-111', async () => {
    const user = userEvent.setup();
    const backend = dialog({
      preview: { packages: [aPackage({ startedAt: null, finishedAt: null })] },
      result: { results: [{ fileName: 'run.zip', created: { runId: 'run-7' }, refused: null }] },
    });

    await user.upload(screen.getByLabelText(t('workflow.runImport.file')), file);
    await user.click(button('workflow.runImport.preview'));
    const card = await screen.findByRole('listitem', { name: 'run.zip' });
    expect(
      within(card).getByText(t('workflow.runImport.workflow', { name: 'Review', version: 2 })),
    ).toBeInTheDocument();
    expect(
      within(card).getByText(t('workflow.runImportWarning.logMissing', { log: 'check-1-1' })),
    ).toBeInTheDocument();
    await user.click(button('workflow.runImport.confirm'));
    await user.click(
      await screen.findByRole('button', { name: t('workflow.runImport.openImported') }),
    );

    expect(onOpenRun).toHaveBeenCalledWith('run-7');
    const sent = backend.upload.mock.calls.map(([, form]) => (form as FormData).get('file'));
    expect(sent).toHaveLength(2);
    expect((sent[0] as File).name).toBe((sent[1] as File).name);
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it('says a package is here already, with the way to open it — S-118', async () => {
    const user = userEvent.setup();
    dialog({
      preview: { packages: [aPackage({ existing: { relation: 'sameContent', runId: 'run-3' } })] },
    });

    await user.upload(screen.getByLabelText(t('workflow.runImport.file')), file);
    await user.click(button('workflow.runImport.preview'));
    expect(await screen.findByText(t('workflow.runImport.alreadyHere'))).toBeInTheDocument();
    await user.click(button('workflow.runImport.openExisting'));

    expect(onOpenRun).toHaveBeenCalledWith('run-3');
  });

  it('says another export of the same run comes in beside it — S-119', async () => {
    const user = userEvent.setup();
    dialog({
      preview: { packages: [aPackage({ existing: { relation: 'sameOrigin', runId: 'run-4' } })] },
    });

    await user.upload(screen.getByLabelText(t('workflow.runImport.file')), file);
    await user.click(button('workflow.runImport.preview'));

    expect(await screen.findByText(t('workflow.runImport.sameOrigin'))).toBeInTheDocument();
  });

  it('says the rule and the entry of a refusal, and a future format — S-120', async () => {
    const user = userEvent.setup();
    dialog({
      preview: new AppError(
        'WORKFLOW_RUN_IMPORT_REJECTED',
        'workflow.error.runImportRejected',
        't',
        {},
        [{ field: '../etc/passwd', rule: 'parentPath' }],
      ),
    });

    await user.upload(screen.getByLabelText(t('workflow.runImport.file')), file);
    await user.click(button('workflow.runImport.preview'));

    expect(await screen.findByText(t('workflow.error.runImportRejected'))).toBeInTheDocument();
    expect(
      screen.getByText(t('workflow.runImportRule.parentPath', { field: '../etc/passwd' })),
    ).toBeInTheDocument();
    expect(t('workflow.error.runImportUnsupported', { format: 'remote-claude/run@9' })).toContain(
      'run@9',
    );
  });

  it('says a package confirmed twice is here already — S-118', async () => {
    const user = userEvent.setup();
    dialog({
      preview: { packages: [aPackage()] },
      result: new AppError(
        'WORKFLOW_RUN_ALREADY_IMPORTED',
        'workflow.error.runAlreadyImported',
        't',
        { runId: 'run-3' },
      ),
    });

    await user.upload(screen.getByLabelText(t('workflow.runImport.file')), file);
    await user.click(button('workflow.runImport.preview'));
    await user.click(await screen.findByRole('button', { name: t('workflow.runImport.confirm') }));

    expect(await screen.findByText(t('workflow.error.runAlreadyImported'))).toBeInTheDocument();
  });

  it('says how each package of many ended — S-121', async () => {
    const user = userEvent.setup();
    dialog({
      preview: {
        packages: [
          aPackage(),
          {
            fileName: 'b.zip',
            run: null,
            refused: {
              code: 'WORKFLOW_RUN_IMPORT_UNSUPPORTED',
              params: { format: 'remote-claude/run@9' },
              details: [],
            },
          },
        ],
      },
      result: {
        results: [
          { fileName: 'run.zip', created: { runId: 'run-7' }, refused: null },
          {
            fileName: 'b.zip',
            created: null,
            refused: {
              code: 'WORKFLOW_RUN_IMPORT_UNSUPPORTED',
              params: { format: 'remote-claude/run@9' },
              details: [],
            },
          },
        ],
      },
    });

    await user.upload(screen.getByLabelText(t('workflow.runImport.file')), file);
    await user.click(button('workflow.runImport.preview'));
    await user.click(await screen.findByRole('button', { name: t('workflow.runImport.confirm') }));

    const results = await screen.findByRole('list', { name: t('workflow.runImport.results') });
    expect(
      within(results).getByText(
        t('workflow.error.runImportUnsupported', { format: 'remote-claude/run@9' }),
      ),
    ).toBeInTheDocument();
    expect(
      within(results).getByRole('button', { name: t('workflow.runImport.openImported') }),
    ).toBeInTheDocument();
  });
});

describe('an imported run in the panel — plan 33, B-22', () => {
  const imported = (overrides = {}) =>
    aRun('run-1', {
      origin: 'imported',
      imported: {
        originRunId: 'o',
        importedAt: '2026-12-08T10:00:00.000Z',
        importedBy: 'u',
        fileName: 'run.zip',
      },
      ...overrides,
    });

  it('marks it, with the file and when, and that it was in course — S-122, S-123', async () => {
    panel(imported({ status: 'running' }));

    expect(await screen.findByText(t('workflow.runImported.badge'))).toBeInTheDocument();
    expect(screen.getByText(/run\.zip/)).toBeInTheDocument();
    expect(screen.getByText(t('workflow.runImported.wasInCourse'))).toBeInTheDocument();
  });

  it('offers no control, and says a decision open at the origin — S-124, S-123', async () => {
    const user = userEvent.setup();
    panel(
      imported({
        status: 'waiting',
        decisions: [
          {
            id: 'd',
            seq: 1,
            step: 's',
            title: 'Go?',
            status: 'open',
            answers: null,
            by: null,
            from: null,
            at: null,
          },
        ],
      }),
    );
    await screen.findByRole('tablist');

    for (const control of ['pause', 'stop', 'abort']) {
      expect(screen.queryByRole('button', { name: t(`workflow.control.${control}`) })).toBeNull();
    }
    await user.click(screen.getByRole('tab', { name: t('workflow.panel.decisions') }));
    expect(
      screen.getByText(t('workflow.runImported.openAtOrigin', { title: 'Go?' })),
    ).toBeInTheDocument();
  });

  it('says the refusal of a control a stale screen sends, and stays up — S-124', async () => {
    const user = userEvent.setup();
    const backend = panel(aRun('run-1', { status: 'running' }));
    backend.respond(() =>
      Promise.reject(aRefusal('WORKFLOW_RUN_IMPORTED', 'workflow.error.runImported')),
    );
    await screen.findByRole('tablist');

    await user.click(button('workflow.control.pause'));

    expect(await screen.findByText(t('workflow.error.runImported'))).toBeInTheDocument();
    expect(screen.getByRole('tablist')).toBeInTheDocument();
  });

  it('opens a conversation this installation has, and says where the others are — S-125', async () => {
    const user = userEvent.setup();
    panel(
      imported({
        steps: [
          aRunStep(1, {
            session: {
              ...aStepSession('s1'),
              conversation: { engine: 'e', id: 'c1' },
              available: true,
            },
          }),
          aRunStep(2, {
            session: {
              ...aStepSession('s2'),
              conversation: { engine: 'e', id: 'c2' },
              available: false,
            },
          }),
        ],
      }),
    );
    await screen.findByRole('tablist');
    for (const summary of screen.getAllByRole('group')) {
      await user.click(within(summary).getAllByText(/./)[0] as HTMLElement);
    }

    await user.click(
      await screen.findByRole('button', { name: t('workflow.runImported.openConversation') }),
    );
    expect(onOpenConversation).toHaveBeenCalledWith({
      folder: expect.any(String),
      id: expect.any(String),
    });
    expect(screen.getByText(t('workflow.runImported.conversationElsewhere'))).toBeInTheDocument();
  });
});

describe('the notice of retention — plan 33, B-22', () => {
  const NOW = Date.parse('2026-12-08T12:00:00.000Z');

  it('says the days left at seven, the next run, and offers the package — S-127', async () => {
    const user = userEvent.setup();
    const onExportBundle = vi.fn();
    const { rerender } = render(
      <RetentionNotice
        retention={{ leavesAt: '2026-12-15T12:00:00.000Z', leavesWithNextRun: false }}
        onExportBundle={onExportBundle}
        now={NOW}
      />,
    );

    expect(screen.getByText(t('workflow.runRetention.inDays', { count: 7 }))).toBeInTheDocument();
    await user.click(button('workflow.runRetention.export'));
    expect(onExportBundle).toHaveBeenCalled();
    rerender(
      <RetentionNotice
        retention={{ leavesAt: null, leavesWithNextRun: true }}
        onExportBundle={onExportBundle}
        now={NOW}
      />,
    );
    expect(screen.getByText(t('workflow.runRetention.nextRun'))).toBeInTheDocument();
    rerender(<RetentionNotice retention={null} onExportBundle={onExportBundle} now={NOW} />);
    expect(screen.queryByRole('note')).toBeNull();
  });
});

describe('the trail and the help — plan 33, B-23', () => {
  it('has the words of the two facts, and the help of the exchange, in both languages — S-128, S-129', () => {
    for (const locale of ['en', 'pt-BR'] as const) {
      const tr = translator(locale);
      expect(tr('audit.eventKind.workflowRunExported', { subject: 'r1' })).toContain('r1');
      expect(tr('audit.eventKind.workflowRunImported', { subject: 'r1' })).toContain('r1');
      for (const key of [
        'workflow.runExchange.helpFormats',
        'workflow.runImport.helpInert',
        'workflow.runImport.helpLoose',
        'workflow.runImport.helpOnce',
      ]) {
        expect(tr(key)).not.toBe(key);
      }
    }
  });
});
