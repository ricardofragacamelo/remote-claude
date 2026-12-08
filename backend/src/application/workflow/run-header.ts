import type { WorkflowRun } from '@remote-claude/contracts';

import type { RunDocumentText } from './ports/run-exchange.port';
import { RUN_HEADER_KEYS } from './run-document-keys';

/** The states of a run that has not ended — exported "in progress" (S-13). */
const IN_COURSE: readonly string[] = ['queued', 'running', 'waiting', 'paused', 'interrupted'];

/** [text] as comment lines — every line of a summary too, so none escapes into the YAML. */
function commented(text: string): string[] {
  return text.split(/\r\n|\r|\n/).map((line) => (line === '' ? '#' : `# ${line}`));
}

/**
 * The header of an exported `.run.yaml` (B-06, D-03): YAML comments in [language] saying the run,
 * who started it and from where, its summary, that it was exported by this tool — with the instant
 * when [exportedAt] is given; a package leaves it out, so the same run gives the same bytes (D-06) —,
 * that importing it creates a read-only run, and "in progress" with where it was when it had not
 * ended. Never the name of an agent: the record names its conversations opaquely (S-16).
 */
export function runHeader(
  record: WorkflowRun,
  text: RunDocumentText,
  language: string,
  exportedAt: Date | null,
): string {
  const t = (key: string, params: Readonly<Record<string, string | number>> = {}) =>
    text.t(language, RUN_HEADER_KEYS[key] ?? key, params);
  const lines = [
    t('title', { workflow: record.workflow.name, version: record.workflow.version }),
    record.trigger.by === null
      ? t('triggeredByEvent', { on: record.trigger.on })
      : t('triggeredBy', { by: record.trigger.by, on: record.trigger.on }),
  ];
  if (record.trigger.from !== null) {
    lines.push(t('from', { from: record.trigger.from }));
  }
  if (IN_COURSE.includes(record.status)) {
    lines.push(t('running', { status: record.status, step: record.position?.step ?? '—' }));
  }
  if (record.summary !== null && record.summary !== '') {
    lines.push(t('summary'), ...record.summary.split(/\r\n|\r|\n/).map((line) => `  ${line}`));
  }
  lines.push(
    exportedAt === null ? t('exported') : t('exportedAt', { at: exportedAt.toISOString() }),
    t('readOnly'),
  );
  return `${lines.flatMap(commented).join('\n')}\n`;
}

/**
 * A file name from a workflow's name — what neither a disk, a zip nor a header trips on (S-15): no
 * control character, no separator, no leading dot; [fallback] when nothing is left, at most [max]
 * characters.
 */
export function safeFileBase(
  name: string,
  fallback = 'run',
  max = Number.POSITIVE_INFINITY,
): string {
  const safe = [...name.normalize('NFKC')]
    .map((char) => (char < ' ' || '\\/:*?"<>|'.includes(char) ? '-' : char))
    .join('')
    .replace(/^\.+/, '')
    .trim();
  return safe === '' ? fallback : safe.slice(0, max);
}

/** `<workflow>-<yyyymmdd-hhmm>-<short id>` — the name of every file of one run's export (B-06). */
export function runFileBase(id: string, workflowName: string, createdAt: Date): string {
  const at = createdAt.toISOString().replace(/[-:]/g, '');
  return `${safeFileBase(workflowName, 'run', 80)}-${at.slice(0, 8)}-${at.slice(9, 13)}-${id.slice(-8)}`;
}

/** [names] made unique, ` (2)`, ` (3)`… before the extension — two runs of a workflow in a minute (S-38). */
export function uniqueNames(names: readonly string[], extension: string): string[] {
  const seen = new Map<string, number>();
  return names.map((name) => {
    const key = name.toLowerCase();
    const count = (seen.get(key) ?? 0) + 1;
    seen.set(key, count);
    return count === 1 ? `${name}${extension}` : `${name} (${String(count)})${extension}`;
  });
}
