import { describe, expect, it } from 'vitest';

import {
  diagnosticReportOf,
  redactText,
  reportJson,
  reportMarkdown,
} from '@/features/diagnostics/lib/health-report';
import { aReport, anItem } from '../../../../support/health';
import { anEntry, NOT_OPERATOR, operatorCapabilities } from '../../../../support/logs';
import { createI18n } from '@/shared/i18n';

const t = createI18n('en').t;
const JWT = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.c2lnbmF0dXJl';
const LINES = [anEntry(1, { level: 'warn', msg: `token=${JWT} and Bearer abc.def`, op: 'x.y' })];

/** The report of a run, for somebody operating or not. */
function input(operator: boolean) {
  return {
    report: aReport([
      anItem('allowlist', {
        category: 'access',
        status: 'warn',
        reason: 'HEALTH_ALLOWLIST_ROOT_MISSING',
        messageKey: 'diagnostics.reason.allowlistRootMissing',
        params: { missing: 1 },
        details: { note: `password=hunter2 ${JWT}` },
      }),
      anItem('gateway'),
    ]),
    capabilities: operator ? operatorCapabilities() : NOT_OPERATOR,
    versions: { web: '1.0.0', backend: '2.0.0' },
    lines: LINES,
    generatedAt: new Date('2026-11-28T12:30:00.000Z'),
  };
}

describe('the diagnostic report — plan 18, B-30, S-115', () => {
  it('redacts the shapes of a secret: a JWT, a bearer, a token-like pair', () => {
    expect(redactText(`a ${JWT} b`)).toBe('a [REDACTED] b');
    expect(redactText('Authorization: Bearer abc.DEF-123')).toBe(
      'Authorization: Bearer [REDACTED]',
    );
    expect(redactText('?access_token=xyz&x=1 "password": "hunter2"')).toBe(
      '?access_token=[REDACTED]&x=1 "password": "[REDACTED]"',
    );
    expect(redactText('nothing secret here')).toBe('nothing secret here');
  });

  it('carries the versions, each check with its reason, and the lines for an operator', () => {
    const report = diagnosticReportOf(input(true));

    expect(report).toMatchObject({
      generatedAt: '2026-11-28T12:30:00.000Z',
      versions: { web: '1.0.0', backend: '2.0.0' },
      operator: true,
      checks: [
        { id: 'allowlist', status: 'warn', reason: 'HEALTH_ALLOWLIST_ROOT_MISSING' },
        { id: 'gateway', status: 'ok' },
      ],
    });
    expect(report.checks[1]).not.toHaveProperty('reason');
    expect(report.lines).toHaveLength(1);

    const markdown = reportMarkdown(t, report);
    expect(markdown).toContain('`allowlist` (HEALTH_ALLOWLIST_ROOT_MISSING)');
    expect(markdown).toContain(t('diagnostics.report.lines'));
    expect(markdown).not.toContain(JWT);
    expect(markdown).toContain('Bearer [REDACTED]');
  });

  it('never carries a line of the log for somebody who does not operate, given or not', () => {
    const report = diagnosticReportOf(input(false));

    expect(report.operator).toBe(false);
    expect(report).not.toHaveProperty('lines');
    expect(reportMarkdown(t, report)).not.toContain(t('diagnostics.report.lines'));
    expect(diagnosticReportOf({ ...input(true), capabilities: undefined })).not.toHaveProperty(
      'lines',
    );
    expect(diagnosticReportOf({ ...input(true), lines: null })).not.toHaveProperty('lines');
  });

  it('downloads as JSON with the same redaction, and an unknown backend version as a dash', () => {
    const json = reportJson(diagnosticReportOf(input(true)));

    expect(json).not.toContain(JWT);
    expect(json).not.toContain('hunter2');
    expect(JSON.parse(json)).toMatchObject({ status: 'ok', capabilities: { operator: true } });
    expect(
      reportMarkdown(
        t,
        diagnosticReportOf({ ...input(false), versions: { web: '1.0.0', backend: null } }),
      ),
    ).toContain(t('diagnostics.report.versions', { web: '1.0.0', backend: '—' }));
  });
});
