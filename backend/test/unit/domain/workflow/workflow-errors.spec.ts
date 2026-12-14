import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
  WORKFLOW_IMPORT_REFUSALS,
  WorkflowActivationStaleError,
  WorkflowAlreadyRunningError,
  WorkflowChangedError,
  WorkflowHeldQueueFullError,
  WorkflowImportUnsupportedError,
  WorkflowInvalidError,
  WorkflowNotActiveError,
  WorkflowNotFoundError,
  WorkflowRemediationStaleError,
  WorkflowEvidenceNotFoundError,
  WorkflowRunNotFoundError,
  WorkflowRunStateConflictError,
  WorkflowWatchLimitError,
  WorkflowRunAlreadyImportedError,
  WorkflowRunExportTooLargeError,
  WorkflowRunImportedError,
  WorkflowRunImportRejectedError,
  WorkflowRunImportUnsupportedError,
  RUN_IMPORT_RULES,
  WorkflowBuilderBusyError,
  WorkflowBuilderEndedError,
  WorkflowBuilderNotFoundError,
  WorkflowBuilderOutputInvalidError,
} from '@domain/workflow';
import { httpStatusFor } from '@shared/errors/error-catalogue';

const repository = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../..');

/** The catalogue of doc 04, as `code → status`, read from the document itself. */
function documentedStatuses(): Map<string, number> {
  const doc = readFileSync(
    path.join(repository, 'docs/architecture/shared/04-errors-and-http.md'),
    'utf8',
  );
  const rows = [...doc.matchAll(/^\| `([A-Z_]+)` \| (\d{3}) \|/gm)];

  return new Map(rows.map((row) => [row[1] ?? '', Number(row[2])]));
}

/** The leaf the key names in a web catalogue, or undefined. */
function translated(catalogue: string, key: string): unknown {
  const tree = JSON.parse(
    readFileSync(path.join(repository, 'web/src/shared/i18n/locales', catalogue), 'utf8'),
  ) as Record<string, unknown>;

  return key
    .split('.')
    .reduce<unknown>(
      (node, part) =>
        typeof node === 'object' && node !== null
          ? (node as Record<string, unknown>)[part]
          : undefined,
      tree,
    );
}

const errors = [
  new WorkflowNotFoundError('w1'),
  new WorkflowRunNotFoundError('r1'),
  new WorkflowChangedError('w1', 3, '@@ -1 +1 @@'),
  new WorkflowInvalidError('w1', 2, 4),
  new WorkflowNotActiveError('w1'),
  new WorkflowAlreadyRunningError('w1', 3),
  new WorkflowHeldQueueFullError('w1', 20),
  new WorkflowWatchLimitError(20),
  new WorkflowActivationStaleError('w1', 2),
  new WorkflowRunStateConflictError('r1', 'succeeded', 'pause'),
  new WorkflowRemediationStaleError('r1', {
    by: 'user-2',
    from: 'mobile',
    at: new Date('2026-12-11T00:00:00Z'),
    action: 'retry',
  }),
  new WorkflowRemediationStaleError('r1', null),
  new WorkflowEvidenceNotFoundError('r1', 'noGit'),
  new WorkflowImportUnsupportedError('futureFormat', 'review.yaml'),
  new WorkflowRunImportedError('r1'),
  new WorkflowRunAlreadyImportedError('r2'),
  new WorkflowRunExportTooLargeError({ limit: 200, count: 201, bytes: 10, maxBytes: 20 }),
  new WorkflowRunImportUnsupportedError('remote-claude/run@2'),
  new WorkflowRunImportRejectedError([{ rule: 'parentPath', field: '../etc/passwd' }]),
  new WorkflowBuilderNotFoundError('c1'),
  new WorkflowBuilderBusyError('c1'),
  new WorkflowBuilderEndedError('c1', 'idle'),
  new WorkflowBuilderOutputInvalidError(),
];

describe('the errors of the workflow — plan 32, S-05', () => {
  it.each(errors.map((error) => [error.code, error] as const))(
    'carries %s with the status doc 04 declares, and both web catalogues translate it',
    (code, error) => {
      const documented = documentedStatuses().get(code);

      expect(documented).toBeDefined();
      expect(httpStatusFor(code)).toBe(documented);
      expect(error.messageKey).toMatch(/^workflow\.error\.[a-zA-Z]+$/);
      expect(translated('en.json', error.messageKey)).toEqual(expect.any(String));
      expect(translated('pt-BR.json', error.messageKey)).toEqual(expect.any(String));
    },
  );

  it('says what exchanging runs needs to say it — plan 33, S-02', () => {
    expect(new WorkflowRunAlreadyImportedError('r2').params).toEqual({ runId: 'r2' });
    expect(
      new WorkflowRunExportTooLargeError({ limit: 200, count: 201, bytes: 10, maxBytes: 20 })
        .params,
    ).toEqual({ limit: 200, count: 201, bytes: 10, maxBytes: 20 });
    expect(new WorkflowRunImportUnsupportedError(null).params).toEqual({ format: null });
    expect(new WorkflowRunImportedError('r1').params).toEqual({});
    const rejected = new WorkflowRunImportRejectedError([
      { rule: 'outsideLayout', field: 'notes.txt' },
      { rule: 'schema', field: '/steps/0/seq' },
    ]);

    expect(rejected.details).toEqual([
      { field: 'notes.txt', rule: 'outsideLayout' },
      { field: '/steps/0/seq', rule: 'schema' },
    ]);
    expect(rejected.message).not.toContain('passwd');
    expect(RUN_IMPORT_RULES).toContain('compressionRatio');
  });

  it('says what a screen needs to say it', () => {
    expect(new WorkflowChangedError('w1', 3, 'diff').params).toEqual({
      currentVersion: 3,
      diff: 'diff',
    });
    expect(new WorkflowInvalidError('w1', 2, 4).params).toEqual({ version: 2, errors: 4 });
    expect(new WorkflowAlreadyRunningError('w1', 3).params).toEqual({ maxParallel: 3 });
    expect(new WorkflowHeldQueueFullError('w1', 20).params).toEqual({ max: 20 });
    expect(new WorkflowWatchLimitError(20).params).toEqual({ max: 20 });
    expect(new WorkflowActivationStaleError('w1', 2).params).toEqual({ version: 2 });
    expect(new WorkflowRunStateConflictError('r1', 'succeeded', 'pause').params).toEqual({
      status: 'succeeded',
      control: 'pause',
    });
    expect(new WorkflowRemediationStaleError('r1', null).params).toEqual({
      by: null,
      from: null,
      at: null,
      action: null,
    });
    expect(new WorkflowEvidenceNotFoundError('r1', 'noCommit').params).toEqual({
      reason: 'noCommit',
    });
    expect(new WorkflowImportUnsupportedError('notYaml', null).params).toEqual({
      reason: 'notYaml',
      fileName: null,
    });
    expect(new WorkflowNotFoundError('w1').params).toEqual({});
  });

  it('says why an assistant conversation refuses — plan 38, S-38, S-54, S-56', () => {
    expect(new WorkflowBuilderNotFoundError('c1').params).toEqual({});
    expect(new WorkflowBuilderNotFoundError('c1').conversationId).toBe('c1');
    expect(new WorkflowBuilderBusyError('c1').params).toEqual({});
    expect(new WorkflowBuilderEndedError('c1', 'failed').params).toEqual({ reason: 'failed' });
    expect(new WorkflowBuilderOutputInvalidError().params).toEqual({});
  });

  it('refuses a file for one of four reasons — D-04 — and a zip with an entry that leaves it — D-61', () => {
    expect(WORKFLOW_IMPORT_REFUSALS).toEqual([
      'notYaml',
      'unknownFormat',
      'futureFormat',
      'notWorkflow',
      'unsafeEntry',
    ]);
  });
});
