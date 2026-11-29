import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { AppError } from '@/shared/api/errors';
import { useCopy } from '@/shared/hooks/useCopy';
import type { CopyState } from '@/shared/hooks/useCopy';
import { logger } from '@/shared/logging/logger';
import { diagnosticReportOf, reportJson, reportMarkdown } from '../lib/health-report';
import type { DiagnosticReport } from '../lib/health-report';
import { saveFile } from '@/shared/lib/download';
import { fetchLogPage } from '../services/logs.service';
import type { HealthReport } from '../types/health';
import type { LogCapabilities, LogEntry } from '../types/logs';

/** How many of the backend's last `warn+` lines an operator's report carries. */
export const REPORT_LINES = 50;

/** What the report actions of the screen need, and what they do. */
export interface DiagnosticReportActions {
  readonly copyState: CopyState;
  readonly busy: boolean;
  readonly error: AppError | null;
  copy(): void;
  download(): void;
}

/** What the report is built from — what the screen already holds. */
export interface DiagnosticReportSource {
  readonly report: HealthReport | undefined;
  readonly capabilities: LogCapabilities | undefined;
  readonly backendVersion: string | null;
  readonly webVersion: string;
}

/** The last `warn+` lines of the backend, for an operator — none for anybody else. */
async function linesFor(capabilities: LogCapabilities | undefined): Promise<LogEntry[] | null> {
  if (capabilities?.operator !== true) {
    return null;
  }

  const page = await fetchLogPage({ level: 'warn' });
  return page.entries.slice(-REPORT_LINES);
}

/**
 * "Copy report" and "download" (plan 18, B-30, S-115): the report a request for help carries instead
 * of a screenshot — markdown on the clipboard, JSON in a file —, redacted, with the backend's last
 * `warn+` lines for an operator alone.
 */
export function useDiagnosticReport(source: DiagnosticReportSource): DiagnosticReportActions {
  const { t } = useTranslation();
  const clipboard = useCopy();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AppError | null>(null);

  const build = useCallback(async (): Promise<DiagnosticReport | null> => {
    const report = source.report;
    if (report === undefined) {
      return null;
    }

    return diagnosticReportOf({
      report,
      capabilities: source.capabilities,
      versions: { web: source.webVersion, backend: source.backendVersion },
      lines: await linesFor(source.capabilities),
      generatedAt: new Date(),
    });
  }, [source.report, source.capabilities, source.webVersion, source.backendVersion]);

  const withReport = useCallback(
    (use: (report: DiagnosticReport) => void) => {
      setBusy(true);
      setError(null);
      build()
        .then((report) => {
          if (report !== null) use(report);
        })
        .catch((failure: unknown) => {
          logger.warn({ op: 'diagnostics.report', err: String(failure) }, 'report not built');
          setError(failure as AppError);
        })
        .finally(() => {
          setBusy(false);
        });
    },
    [build],
  );

  const { copy: copyText } = clipboard;

  return {
    copyState: clipboard.state,
    busy,
    error,
    copy: () => {
      withReport((report) => {
        copyText(reportMarkdown(t, report));
      });
    },
    download: () => {
      withReport((report) => {
        saveFile(
          new Blob([reportJson(report)], { type: 'application/json' }),
          `diagnostic-report-${report.generatedAt.replace(/[:.]/g, '')}.json`,
        );
      });
    },
  };
}
