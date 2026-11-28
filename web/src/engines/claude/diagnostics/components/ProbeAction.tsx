import { Activity } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { DiagnosticsProbeOutcomePayload } from '@remote-claude/contracts';

import { ErrorState } from '@/shared/components/ErrorState';
import { LearnMore } from '@/shared/components/LearnMore';
import { Button } from '@/shared/components/ui/button';
import { useProbe } from '../hooks/useProbe';
import { PROBE_HELP_ID } from '../lib/probe-help';

/** What the probe found, named in full. */
const RESULTS: Readonly<Record<DiagnosticsProbeOutcomePayload['result'], string>> = {
  ok: 'engines.claude.diagnostics.probeOk',
  notLoggedIn: 'engines.claude.diagnostics.probeNotLoggedIn',
  rateLimited: 'engines.claude.diagnostics.probeRateLimited',
  failed: 'engines.claude.diagnostics.probeFailed',
};

/** What the probe found, as a result — it ran, whatever it found. */
function ProbeOutcome({
  outcome,
}: {
  readonly outcome: DiagnosticsProbeOutcomePayload;
}): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <p role="status" className="text-ui-sm">
      {t(RESULTS[outcome.result])}{' '}
      {t('engines.claude.diagnostics.probeDetails', {
        model: outcome.model ?? '—',
        latency: outcome.latencyMs,
        cost: outcome.costUsd === null ? '—' : Number(outcome.costUsd).toFixed(4),
        reason: outcome.reason ?? '—',
      })}
    </p>
  );
}

/**
 * The active probe of Claude on the health screen (plan 18, B-26, B-29, D-14): for an operator, a
 * real minimal prompt that says whether the agent answers end to end — with its cost said **before**
 * the click. Registered by the extension into the screen's registry; the screen never names it.
 */
export function ProbeAction(): React.JSX.Element {
  const { t } = useTranslation();
  const probe = useProbe();

  return (
    <div className="flex flex-col gap-2 rounded-md border border-dashed border-border p-3">
      <p className="text-ui font-ui-strong">{t('engines.claude.diagnostics.probeTitle')}</p>
      <p className="text-ui-sm text-muted-foreground">
        {t('engines.claude.diagnostics.probeCost')}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="touch"
          disabled={probe.running}
          aria-busy={probe.running}
          onClick={probe.run}
        >
          <Activity className="size-4" aria-hidden />
          {t(
            probe.running
              ? 'engines.claude.diagnostics.probeRunning'
              : 'engines.claude.diagnostics.probeAction',
          )}
        </Button>
        <LearnMore section={PROBE_HELP_ID} topic={t('engines.claude.diagnostics.probeTitle')} />
      </div>
      {probe.error !== null && <ErrorState error={probe.error} />}
      {probe.outcome !== null && <ProbeOutcome outcome={probe.outcome} />}
    </div>
  );
}
