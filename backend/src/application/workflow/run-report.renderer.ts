import type { WorkflowRun } from '@remote-claude/contracts';

import type { RunDocumentText, RunReportRenderer } from './ports/run-exchange.port';
import { RUN_REPORT_KEYS } from './run-document-keys';

/** How many entries of the timeline a report lists before it says how many more (S-27). */
export const REPORT_TIMELINE_LIMIT = 200;

/** Characters Markdown or HTML would read as markup — each one escaped in a text of the user or agent. */
const MARKUP = /[\\`*_{}[\]()#+\-!|~:]/g;

/**
 * [text] as data, never markup (D-08, S-25): `&`, `<` and `>` as entities, every character Markdown
 * reads escaped — a `:` too, so no `https://` becomes a link —, a `www.` broken the same way, and a
 * number at the start of a line kept from becoming a list.
 */
export function escapeMarkdown(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(MARKUP, (char) => `\\${char}`)
    .replace(/\bwww\./gi, (www) => `${www.slice(0, 3)}\\.`)
    .replace(/^(\s*\d+)\./gm, '$1\\.');
}

/** A code fence longer than the longest run of backticks of [content] — so none closes it early (S-26). */
export function fenced(content: string): string {
  const longest = Math.max(0, ...[...content.matchAll(/`+/g)].map((run) => run[0].length));
  const fence = '`'.repeat(Math.max(3, longest + 1));
  return `${fence}text\n${content.replace(/\n$/, '')}\n${fence}`;
}

/** A value of a step's output, as text — strings as they are, the rest as JSON. */
function valueText(value: unknown): string {
  return typeof value === 'string' ? value : JSON.stringify(value);
}

/** The commits the steps reported (`output.commit`), in the order they ran. */
function commitsOf(record: WorkflowRun): string[] {
  return record.steps.flatMap((step) => {
    const commit = step.output?.['commit'];
    return typeof commit === 'string' && commit !== '' ? [commit] : [];
  });
}

/**
 * The report of a run in Markdown (plan 33, B-08; proposal §7.4): heading, summary, the timeline by
 * batch, the errors with their diagnosis and the remediation applied, the decisions — answered by a
 * person, and taken by a deadline — apart, the cost and the commits; in the language of who asks.
 * Pure: the same record, language and instant give the same text; plan 37 sends it by `email.send`
 * through {@link RunReportRenderer}.
 */
export class MarkdownRunReport implements RunReportRenderer {
  constructor(private readonly text: RunDocumentText) {}

  render(record: WorkflowRun, language: string, exportedAt: Date): string {
    const t = (key: string, params: Readonly<Record<string, string | number>> = {}) =>
      this.text.t(language, RUN_REPORT_KEYS[key] ?? (RUN_REPORT_KEYS['unknown'] as string), params);
    const sections = [
      this.heading(record, t, exportedAt),
      this.summary(record, t),
      this.timeline(record, t),
      this.errors(record, t),
      this.decisions(record, t),
      this.cost(record, t),
    ].filter((section) => section !== '');
    return `${sections.join('\n\n')}\n`;
  }

  private heading(record: WorkflowRun, t: Translate, exportedAt: Date): string {
    const lines = [
      `# ${t('title', { workflow: escapeMarkdown(record.workflow.name), version: record.workflow.version })}`,
      '',
      `- ${t('statusLine', { status: t(`status.${record.status}`) })}`,
      `- ${t('started', { at: record.startedAt ?? '—' })}`,
      `- ${t('finished', { at: record.finishedAt ?? '—' })}`,
      `- ${t('trigger', { on: escapeMarkdown(record.trigger.on), by: escapeMarkdown(record.trigger.by ?? '—') })}`,
    ];
    if (record.origin === 'imported') {
      lines.push(`- ${t('imported')}`);
    }
    lines.push('', `_${t('exportedAt', { at: exportedAt.toISOString() })}_`);
    return lines.join('\n');
  }

  private summary(record: WorkflowRun, t: Translate): string {
    return record.summary === null || record.summary === ''
      ? ''
      : `## ${t('summary')}\n\n${escapeMarkdown(record.summary)}`;
  }

  /** One line per entry, grouped under its batch; past the limit, how many more and "see the package". */
  private timeline(record: WorkflowRun, t: Translate): string {
    const steps = [...record.steps].sort((a, b) => a.seq - b.seq);
    const shown = steps.slice(0, REPORT_TIMELINE_LIMIT);
    const lines = [`## ${t('timeline')}`, ''];
    let batch: number | null = null;
    for (const step of shown) {
      if (step.item !== null && step.item.index !== batch) {
        batch = step.item.index;
        lines.push(
          `- **${t('batch', { index: batch + 1, value: escapeMarkdown(step.item.value) })}**`,
        );
      }
      const indent = step.item === null ? '' : '  ';
      const outcome = t(`stepStatus.${step.status}`);
      lines.push(`${indent}- ${String(step.seq)}. ${escapeMarkdown(step.step)} — ${outcome}`);
    }
    if (steps.length > shown.length) {
      lines.push('', `_${t('omitted', { count: steps.length - shown.length })}_`);
    }
    return steps.length === 0 ? `## ${t('timeline')}\n\n${t('noSteps')}` : lines.join('\n');
  }

  /** Each entry that ended in error: its kind, the excerpt, the diagnosis, and what was done about it. */
  private errors(record: WorkflowRun, t: Translate): string {
    const failed = record.steps.filter((step) => step.error !== null);
    if (failed.length === 0) {
      return '';
    }
    const blocks = failed.map((step) => {
      const error = step.error as NonNullable<typeof step.error>;
      const lines = [
        `### ${t('errorOf', { step: escapeMarkdown(step.step), seq: step.seq, kind: escapeMarkdown(error.kind) })}`,
      ];
      if (error.details !== null && error.details !== '') {
        lines.push('', fenced(error.details));
      }
      if (error.diagnosis !== null) {
        lines.push('', `**${t('diagnosis')}**`, '');
        for (const [key, value] of Object.entries(error.diagnosis)) {
          lines.push(`- ${escapeMarkdown(key)}: ${escapeMarkdown(valueText(value))}`);
        }
      }
      if (error.log !== null) {
        lines.push('', t('log', { name: escapeMarkdown(error.log) }));
      }
      for (const remediation of record.remediations.filter((r) => r.errorSeq === step.seq)) {
        lines.push(
          '',
          t('remediation', {
            action: escapeMarkdown(remediation.action),
            by: escapeMarkdown(remediation.by),
            outcome: t(`outcome.${remediation.outcome ?? 'pending'}`),
          }),
        );
        if (remediation.text !== null && remediation.text !== '') {
          lines.push('', fenced(remediation.text));
        }
      }
      return lines.join('\n');
    });
    return [`## ${t('errors')}`, ...blocks].join('\n\n');
  }

  /** Answered by a person, and taken by a deadline — apart (S-23). */
  private decisions(record: WorkflowRun, t: Translate): string {
    if (record.decisions.length === 0) {
      return '';
    }
    const line = (decision: WorkflowRun['decisions'][number]) => {
      const answers = (decision.answers ?? [])
        .map((answer) => escapeMarkdown(JSON.stringify(answer)))
        .join('; ');
      return `- ${escapeMarkdown(decision.title)} — ${t(`decisionStatus.${decision.status}`)}${answers === '' ? '' : `: ${answers}`}`;
    };
    const byDeadline = record.decisions.filter((decision) => decision.by === 'deadline');
    const byPerson = record.decisions.filter((decision) => decision.by !== 'deadline');
    const parts = [`## ${t('decisions.title')}`];
    if (byPerson.length > 0) {
      parts.push(`### ${t('decisions.person')}\n\n${byPerson.map(line).join('\n')}`);
    }
    if (byDeadline.length > 0) {
      parts.push(`### ${t('decisions.deadline')}\n\n${byDeadline.map(line).join('\n')}`);
    }
    return parts.join('\n\n');
  }

  private cost(record: WorkflowRun, t: Translate): string {
    const lines = [
      `## ${t('cost')}`,
      '',
      `- ${t('costLine', { amount: record.cost.amount, unit: record.cost.unit, sessions: record.sessions })}`,
    ];
    const commits = commitsOf(record);
    if (commits.length > 0) {
      lines.push(
        '',
        `## ${t('commits')}`,
        '',
        ...commits.map((commit) => `- ${escapeMarkdown(commit)}`),
      );
    }
    return lines.join('\n');
  }
}

type Translate = (key: string, params?: Readonly<Record<string, string | number>>) => string;
