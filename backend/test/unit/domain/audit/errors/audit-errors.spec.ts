import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  AuditEntryNotFoundError,
  AuditEntryPurgedError,
  AuditExportTooLargeError,
  AuditViewLimitReachedError,
  AuditViewNameTakenError,
  AuditViewNotFoundError,
} from '@domain/audit';
import { DomainError } from '@domain/shared';
import { httpStatusFor, toErrorEnvelope } from '@shared/errors/error-catalogue';

const REPO = path.join(import.meta.dirname, '../../../../../..');

/** The rows of the catalogue of doc 04 — the source of truth, written before the code (B-04). */
function documentedStatuses(): Map<string, number> {
  const doc = readFileSync(
    path.join(REPO, 'docs/architecture/shared/04-errors-and-http.md'),
    'utf8',
  );
  return new Map(
    [...doc.matchAll(/^\| `([A-Z_]+)` \| (\d{3}) \|/gm)].map((row) => [
      row[1] ?? '',
      Number(row[2]),
    ]),
  );
}

/** A key of a nested JSON catalogue, or `undefined`. */
function keyIn(file: string, key: string): unknown {
  const catalogue = JSON.parse(readFileSync(path.join(REPO, file), 'utf8')) as unknown;
  return key
    .split('.')
    .reduce<unknown>(
      (node, part) =>
        node !== null && typeof node === 'object'
          ? (node as Record<string, unknown>)[part]
          : undefined,
      catalogue,
    );
}

const ERRORS = [
  [
    new AuditEntryNotFoundError('01J'),
    'AUDIT_ENTRY_NOT_FOUND',
    404,
    'audit.error.entryNotFound',
    {},
  ],
  [new AuditEntryPurgedError('01J'), 'AUDIT_ENTRY_PURGED', 410, 'audit.error.entryPurged', {}],
  [
    new AuditExportTooLargeError(10_000, 12_400),
    'AUDIT_EXPORT_TOO_LARGE',
    422,
    'audit.error.exportTooLarge',
    { limit: 10_000, count: 12_400 },
  ],
  [
    new AuditViewNotFoundError('v1'),
    'AUDIT_VIEW_NOT_FOUND',
    404,
    'audit.error.viewNotFound',
    { viewId: 'v1' },
  ],
  [
    new AuditViewNameTakenError('mine'),
    'AUDIT_VIEW_NAME_TAKEN',
    409,
    'audit.error.viewNameTaken',
    { name: 'mine' },
  ],
  [
    new AuditViewLimitReachedError(50),
    'AUDIT_VIEW_LIMIT_REACHED',
    422,
    'audit.error.viewLimitReached',
    { limit: 50 },
  ],
] as const;

describe('the new refusals of the trail — plan 14, B-04', () => {
  it.each(ERRORS)(
    '%s is %s, %i, with its key and parameters',
    (error, code, status, key, params) => {
      expect(error).toBeInstanceOf(DomainError);
      expect(error.code).toBe(code);
      expect(httpStatusFor(error.code)).toBe(status);
      expect(error.messageKey).toBe(key);
      expect(error.params).toEqual(params);
      expect(toErrorEnvelope(error, 't').error.httpEquivalent).toBe(status);
    },
  );

  it('every code is in the catalogue of doc 04 with the same status — S-03', () => {
    const documented = documentedStatuses();

    for (const [error] of ERRORS) {
      expect(documented.get(error.code), error.code).toBe(httpStatusFor(error.code));
    }
  });

  it('every key is translated in en and pt-BR, and says what to do — S-04, S-114', () => {
    for (const [error] of ERRORS) {
      for (const file of [
        'web/src/shared/i18n/locales/en.json',
        'web/src/shared/i18n/locales/pt-BR.json',
      ]) {
        const text = keyIn(file, error.messageKey);
        expect(text, `${file} ${error.messageKey}`).toEqual(expect.any(String));
        // A sentence that tells what to do has more than the failure in it.
        expect(
          String(text)
            .split(/[.!]/)
            .filter((part) => part.trim() !== '').length,
        ).toBeGreaterThan(1);
      }
    }
  });
});
