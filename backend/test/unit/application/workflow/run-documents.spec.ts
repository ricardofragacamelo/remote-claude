import { describe, expect, it } from 'vitest';

import {
  escapeMarkdown,
  fenced,
  MarkdownRunReport,
  REPORT_TIMELINE_LIMIT,
  runFileBase,
  runHeader,
  safeFileBase,
  uniqueNames,
} from '@application/workflow';
import type { RunReportRenderer } from '@application/workflow';
import { DocumentTranslator } from '@shared/i18n/document-translator';
import { aRecordStep, aRunRecord } from '../../../support/builders/run-record.builder';

const text = new DocumentTranslator();
const AT = new Date('2026-12-08T09:00:00.000Z');

describe('the header of an exported run — plan 33, B-06', () => {
  it('says who, from where, the summary and that importing is read-only, in pt-BR and in en — S-11', () => {
    const record = aRunRecord({ summary: 'Feito.\nDuas linhas.' });
    const pt = runHeader(record, text, 'pt-BR', AT);
    const en = runHeader(record, text, 'en', AT);

    expect(pt).toContain('# Disparada por Ricardo (manual)');
    expect(pt).toContain('# De: web');
    expect(pt).toContain('#   Duas linhas.');
    expect(pt).toContain('# Exportada pelo remote-claude em 2026-12-08T09:00:00.000Z.');
    expect(pt).toContain('somente leitura');
    expect(en).toContain('# Started by Ricardo (manual)');
    expect(en).toContain('read-only run');
    expect(
      pt
        .split('\n')
        .filter((line) => line !== '')
        .every((line) => line.startsWith('#')),
    ).toBe(true);
  });

  it('says a run in course is in progress, and where it was — S-13', () => {
    const record = aRunRecord({
      status: 'running',
      trigger: { ...aRunRecord().trigger, by: null, from: null, on: 'session.closed' },
      position: {
        step: 'review',
        seq: 3,
        item: null,
        attempt: 1,
        since: '2026-12-07T10:00:00.000Z',
      },
      summary: null,
    });
    const header = runHeader(record, text, 'en', AT);

    expect(header).toContain('In progress');
    expect(header).toContain('at the step review');
    expect(header).toContain('Started by the trigger session.closed');
    expect(header).not.toContain('From:');
  });

  it('leaves the instant out of a package, so the same run gives the same bytes — D-06', () => {
    const header = runHeader(aRunRecord(), text, 'en', null);

    expect(header).toContain('# Exported by remote-claude.');
    expect(header).not.toContain('2026-12-08');
  });

  it('names no agent: a conversation is an opaque reference — S-16', () => {
    const header = runHeader(aRunRecord(), text, 'en', AT);

    expect(header.toLowerCase()).not.toContain('claude code');
  });
});

describe('the name of an exported file — S-15, S-38', () => {
  it('reduces a workflow name to characters a disk and a zip take', () => {
    expect(safeFileBase('Implementar spec em lotes/ä')).toBe('Implementar spec em lotes-ä');
    expect(safeFileBase('...')).toBe('run');
    expect(safeFileBase('a:b*c?')).toBe('a-b-c-');
    expect(
      runFileBase('01JWRUN00000000000000ABCDEFGH', 'Revisar', new Date('2026-12-07T10:05:00.000Z')),
    ).toBe('Revisar-20261207-1005-ABCDEFGH');
  });

  it('makes two names of one workflow in one minute different', () => {
    expect(uniqueNames(['a', 'A', 'b', 'a'], '.zip')).toEqual([
      'a.zip',
      'A (2).zip',
      'b.zip',
      'a (3).zip',
    ]);
  });
});

describe('the report in Markdown — plan 33, B-08', () => {
  const report: RunReportRenderer = new MarkdownRunReport(text);

  it('has the heading, the summary, a line per batch, the decisions apart, the cost and the commits — S-23', () => {
    const record = aRunRecord({
      steps: [
        aRecordStep(1, { step: 'plan' }),
        aRecordStep(2, {
          step: 'build',
          item: { index: 0, value: 'fase 1' },
          output: { commit: '9b1e2d4 fase 1' },
        }),
        aRecordStep(3, { step: 'build', item: { index: 1, value: 'fase 2' } }),
      ],
      decisions: [
        {
          id: 'd1',
          seq: 1,
          step: 'plan',
          title: 'Seguir?',
          status: 'answered',
          answers: null,
          by: 'user',
          from: 'web',
          at: null,
        },
        {
          id: 'd2',
          seq: 2,
          step: 'build',
          title: 'Merge?',
          status: 'answered',
          answers: null,
          by: 'deadline',
          from: null,
          at: null,
        },
      ],
    });
    const md = report.render(record, 'en', AT);

    expect(md).toMatch(/^# Run of Revisar — version 2/);
    expect(md).toContain('## Summary\n\nAll done.');
    expect(md).toContain('**Batch 1: fase 1**');
    expect(md).toContain('**Batch 2: fase 2**');
    expect(md).toContain('### Answered by a person\n\n- Seguir?');
    expect(md).toContain('### Taken at the deadline\n\n- Merge?');
    expect(md).toContain('0.42 usd in 2 sessions');
    expect(md).toContain('## Commits\n\n- 9b1e2d4 fase 1');
  });

  it('shows the error, its diagnosis and the remediation applied with how it went — S-24', () => {
    const record = aRunRecord({
      status: 'succeeded',
      steps: [
        aRecordStep(1, {
          status: 'failed',
          error: {
            kind: 'sessionFailed',
            messageKey: 'workflow.runError.sessionFailed',
            params: {},
            details: 'exit 1',
            log: 'check-1-1',
            diagnosis: { cause: 'flaky test' },
            remediations: [],
            open: false,
          },
        }),
        aRecordStep(2),
      ],
      remediations: [
        {
          at: '2026-12-07T10:02:00.000Z',
          errorSeq: 1,
          action: 'retry',
          text: 'try again',
          by: 'Ricardo',
          from: 'web',
          outcome: 'succeeded',
        },
      ],
    });
    const md = report.render(record, 'pt-BR', AT);

    expect(md).toContain('## Erros');
    expect(md).toContain('review (entrada 1): sessionFailed');
    expect(md).toContain('```text\nexit 1\n```');
    expect(md).toContain('- cause: flaky test');
    expect(md).toContain('Log: check\\-1\\-1 (no pacote)');
    expect(md).toContain('Remediação retry por Ricardo: deu certo');
  });

  it('writes what the agent wrote as data: no tag, no link — S-25', () => {
    const md = report.render(
      aRunRecord({
        summary: '<img src=x onerror=alert(1)> [clique](javascript:alert(1)) https://x.io www.y.io',
      }),
      'en',
      AT,
    );

    expect(md).not.toContain('<img');
    expect(md).toContain('&lt;img');
    expect(md).not.toMatch(/\[clique\]\(/);
    expect(md).not.toContain('https://');
    expect(md).not.toContain('www.y');
  });

  it('fences a log with five backticks in six, and the text after it stays outside — S-26', () => {
    const details = 'before ````` after';
    const md = report.render(
      aRunRecord({
        steps: [
          aRecordStep(1, {
            status: 'failed',
            error: {
              kind: 'timeout',
              messageKey: 'k',
              params: {},
              details,
              log: null,
              diagnosis: null,
              remediations: [],
              open: true,
            },
          }),
        ],
      }),
      'en',
      AT,
    );

    expect(md).toContain('``````text\nbefore ````` after\n``````');
    expect(fenced('a')).toBe('```text\na\n```');
    expect(md.indexOf('## Cost')).toBeGreaterThan(md.indexOf('``````\n'));
  });

  it('cuts a timeline of 500 entries, counting what was left out and pointing at the package — S-27', () => {
    const steps = Array.from({ length: 500 }, (_, index) => aRecordStep(index + 1));
    const md = report.render(aRunRecord({ steps }), 'en', AT);

    expect(md).toContain(`${String(500 - REPORT_TIMELINE_LIMIT)} more entries are not listed here`);
    expect(md).toContain('see the package');
    expect(md).not.toContain(`- ${String(REPORT_TIMELINE_LIMIT + 1)}. review`);
    expect(md).toContain(`- ${String(REPORT_TIMELINE_LIMIT)}. review`);
  });

  it('is in the language asked, and the words of the user as they were written — S-28', () => {
    const md = report.render(aRunRecord({ summary: 'Revisão concluída' }), 'pt-BR', AT);

    expect(md).toContain('## Resumo\n\nRevisão concluída');
    expect(md).toContain('Estado: concluída');
    expect(report.render(aRunRecord(), 'fr', AT)).toContain('Status: succeeded');
  });

  it('is reached through its port, with no HTTP — S-29', () => {
    const md = report.render(
      aRunRecord({ steps: [], origin: 'imported', summary: null }),
      'en',
      AT,
    );

    expect(md).toContain('No step ran.');
    expect(md).toContain('Imported from another installation');
    expect(md).not.toContain('## Summary');
  });

  it('says what is missing plainly, and leaves out what is empty', () => {
    const md = report.render(
      aRunRecord({
        trigger: { ...aRunRecord().trigger, by: null },
        startedAt: null,
        finishedAt: null,
        summary: '',
        steps: [
          aRecordStep(2, { output: { commit: '' } }),
          aRecordStep(1, {
            status: 'failed',
            output: { commit: 3 },
            error: {
              kind: 'timeout',
              messageKey: 'k',
              params: {},
              details: '',
              log: null,
              diagnosis: { tries: 2 },
              remediations: [],
              open: true,
            },
          }),
        ],
        remediations: [
          {
            at: '2026-12-07T10:02:00.000Z',
            errorSeq: 1,
            action: 'stop',
            text: '',
            by: 'Ana',
            from: null,
            outcome: null,
          },
        ],
        decisions: [
          {
            id: 'd',
            seq: 1,
            step: 'review',
            title: 'Ok?',
            status: 'open',
            answers: null,
            by: null,
            from: null,
            at: null,
          },
        ],
      }),
      'en',
      AT,
    );

    expect(md).toContain('Started: —');
    expect(md).toContain('by —');
    expect(md).not.toContain('## Summary');
    expect(md.indexOf('- 1. review')).toBeLessThan(md.indexOf('- 2. review'));
    expect(md).toContain('- tries: 2');
    expect(md).toContain('Remediation stop by Ana: pending');
    expect(md).not.toContain('```text\n\n```');
    expect(md).toContain('- Ok? — open\n');
    expect(md).not.toContain('## Commits');
  });

  it('escapes every character Markdown reads', () => {
    expect(escapeMarkdown('*a* _b_ `c` # d | e ~f~ 1. g & <h>')).toBe(
      '\\*a\\* \\_b\\_ \\`c\\` \\# d \\| e \\~f\\~ 1. g &amp; &lt;h&gt;',
    );
    expect(escapeMarkdown('2. item')).toBe('2\\. item');
  });
});

describe('the language of a document — S-12', () => {
  it.each([
    ['pt-BR,pt;q=0.9,en;q=0.8', 'pt-BR'],
    ['pt', 'pt-BR'],
    ['en-US', 'en'],
    ['fr', 'en'],
    ['fr;q=0.9, pt;q=0.5', 'pt-BR'],
    ['', 'en'],
    ['*', 'en'],
  ])('reads %j as %s', (header, language) => {
    expect(text.language(header)).toBe(language);
  });

  it('falls to en without a header, and for a language it does not speak', () => {
    expect(text.language(null)).toBe('en');
    expect(text.t('fr', 'workflow.runReport.summary')).toBe('Summary');
  });
});
