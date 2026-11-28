import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { ProbeAction } from '@/engines/claude/diagnostics';
import { DiagnosticReportPanel } from '@/features/diagnostics/components/DiagnosticReportPanel';
import { HealthGroups } from '@/features/diagnostics/components/HealthGroups';
import { HealthSummary } from '@/features/diagnostics/components/HealthSummary';
import type { Health } from '@/features/diagnostics/hooks/useHealth';
import { api } from '@/shared/api/api';
import { AppError } from '@/shared/api/errors';
import { aReport, anItem } from '../../../support/health';
import { NOT_OPERATOR, operatorCapabilities } from '../../../support/logs';
import { render, renderRouted, translator } from '../../../support/render';

const t = translator('en');

/** The health as a screen would hold it — each spec overrides what it is about. */
function aHealth(overrides: Partial<Health> = {}): Health {
  return {
    report: aReport([anItem('gateway')]),
    isLoading: false,
    unreachable: false,
    error: null,
    running: null,
    runError: null,
    checkAgain: vi.fn(),
    checkOne: vi.fn(),
    reload: vi.fn(),
    ...overrides,
  };
}

describe('the parts of the health screen — plan 18, B-29, B-30', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows no action of an extension that brings none, nor one of another engine', async () => {
    const health = aHealth();
    renderRouted(
      <HealthGroups
        groups={[
          {
            id: 'engine:x',
            category: 'engine',
            engine: { id: 'x', displayName: 'Agent X' },
            items: [
              anItem('engine:x', {
                category: 'engine',
                engine: { id: 'x', displayName: 'Agent X' },
              }),
            ],
          },
        ]}
        health={health}
        operator
        extensions={[
          { id: 'x.health', engine: 'x', position: 1 },
          {
            id: 'y.health',
            engine: 'y',
            position: 2,
            Action: () => <p data-testid="other-engine-action" />,
          },
        ]}
      />,
    );

    expect(await screen.findByRole('heading', { name: 'Agent X', level: 2 })).toBeVisible();
    expect(screen.queryByTestId('other-engine-action')).toBeNull();
  });

  it('says the wait of a refusal that named none as zero seconds', () => {
    render(
      <HealthSummary
        health={aHealth({
          runError: new AppError('RATE_LIMITED', 'common.error.rateLimited', 't1'),
        })}
      />,
    );

    expect(screen.getByText(t('diagnostics.health.rateLimited', { seconds: 0 }))).toBeVisible();
  });

  it('says while a run of every check is in flight', () => {
    render(<HealthSummary health={aHealth({ running: 'all' })} />);

    expect(screen.getByRole('button', { name: t('diagnostics.health.checking') })).toBeDisabled();
  });

  it('runs the probe once, says it is running, and an answer with nothing measured as dashes', async () => {
    let answer: (value: unknown) => void = () => undefined;
    vi.spyOn(api, 'post').mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    render(<ProbeAction />);

    await userEvent.click(
      screen.getByRole('button', { name: t('engines.claude.diagnostics.probeAction') }),
    );
    expect(
      screen.getByRole('button', { name: t('engines.claude.diagnostics.probeRunning') }),
    ).toBeDisabled();

    answer({ result: 'failed', model: null, latencyMs: 9, costUsd: null, reason: null, at: 'x' });
    expect(
      await screen.findByText(
        `${t('engines.claude.diagnostics.probeFailed')} ${t('engines.claude.diagnostics.probeDetails', { model: '—', latency: 9, cost: '—', reason: '—' })}`,
      ),
    ).toBeVisible();
  });

  it('says when the browser refused the clipboard, and that the lines are the operator’s', async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'));
    render(
      <DiagnosticReportPanel
        report={aReport([anItem('gateway')])}
        capabilities={NOT_OPERATOR}
        backendVersion={null}
        webVersion="1"
      />,
    );

    expect(screen.getByText(t('diagnostics.report.noLines'))).toBeVisible();
    await user.click(screen.getByRole('button', { name: t('diagnostics.report.copy') }));
    expect(await screen.findByText(t('diagnostics.report.copyFailed'))).toBeVisible();
  });

  it('says why an operator’s report was not built when the log did not answer', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'get').mockRejectedValue(
      new AppError('SERVICE_UNAVAILABLE', 'diagnostics.error.trailUnavailable', 't1'),
    );
    render(
      <DiagnosticReportPanel
        report={aReport([anItem('gateway')])}
        capabilities={operatorCapabilities()}
        backendVersion="2"
        webVersion="1"
      />,
    );

    expect(screen.queryByText(t('diagnostics.report.noLines'))).toBeNull();
    await user.click(screen.getByRole('button', { name: t('diagnostics.report.download') }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      t('diagnostics.error.trailUnavailable'),
    );
  });
});
