import { describe, expect, it } from 'vitest';

import { MarkdownRunReport, RunMarkdown } from '@application/workflow';
import { DocumentTranslator } from '@shared/i18n/document-translator';
import { InMemoryWorkflowRepository } from '../../../support/fakes/in-memory-workflow.repository';
import { run } from '../../../support/workflow/action-context';
import { FakeDesk } from '../../../support/workflow/actions-harness';

/** The Markdown of a run an `email.send` carries (plan 37, B-06, D-08). */
describe('the Markdown of a run as it is now', () => {
  it('renders the run in the language asked, its version gone or not', async () => {
    const markdown = new RunMarkdown(
      new InMemoryWorkflowRepository(),
      new FakeDesk(),
      new MarkdownRunReport(new DocumentTranslator()),
    );
    const now = new Date('2026-12-18T10:00:00.000Z');

    const english = await markdown.of(run(), 'en', now);
    const portuguese = await markdown.of(run(), 'pt-BR', now);

    expect(english).toMatch(/^# Run of /);
    expect(portuguese).not.toBe(english);
    expect(english).toContain(now.toISOString());
  });

  it('reads the decisions the run linked', async () => {
    const desk = new FakeDesk();
    const id = await desk.open({
      userId: 'u',
      runId: 'run-1',
      workflowName: 'W',
      step: 'ask',
      seq: 1,
      attempt: 1,
      title: 'Pick one',
      questions: [],
    } as unknown as Parameters<FakeDesk['open']>[0]);
    const markdown = new RunMarkdown(
      new InMemoryWorkflowRepository(),
      desk,
      new MarkdownRunReport(new DocumentTranslator()),
    );
    const text = await markdown.of(
      run({ decisions: [{ decisionId: id, stepSeq: 1, step: 'ask', itemIndex: null }] }),
      'en',
      new Date('2026-12-18T10:00:00.000Z'),
    );
    expect(text).toContain('Pick one');
  });
});
