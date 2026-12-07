import busboy from 'busboy';
import type { Request } from 'express';

import { InputValidationError } from '@shared/errors/input-validation.error';

/** The one file of a multipart import, and its `targets` field when it sent one. */
export interface ImportUpload {
  readonly fileName: string;
  readonly bytes: Uint8Array;
  readonly targets: string | null;
}

/**
 * The file of `POST /workflows/import` sent as `multipart/form-data` (plan 32, B-33): one part
 * `file`, kept up to [maxBytes] + 1 — one byte past is enough for the import to refuse it by its
 * ceiling, and nothing past it is kept — and an optional `targets` field.
 *
 * @throws {InputValidationError} no file part, or a malformed body
 */
export function readImportUpload(request: Request, maxBytes: number): Promise<ImportUpload> {
  return new Promise((resolve, reject) => {
    const parser = busboy({
      headers: request.headers,
      limits: { files: 4, fields: 4, fileSize: maxBytes + 1 },
    });
    let file: { fileName: string; chunks: Buffer[] } | null = null;
    let targets: string | null = null;
    const malformed = (): void => {
      reject(new InputValidationError([{ field: 'file', rule: 'multipart' }]));
    };
    parser.on('file', (name, stream, info) => {
      // A body cut in the middle ends the part too: the refusal is the parser's, said once.
      stream.on('error', malformed);
      if (name !== 'file') {
        stream.resume();
        return;
      }
      const current = { fileName: info.filename, chunks: [] as Buffer[] };
      file = current;
      stream.on('data', (chunk: Buffer) => current.chunks.push(chunk));
    });
    parser.on('field', (name, value) => {
      if (name === 'targets') {
        targets = value;
      }
    });
    parser.on('error', malformed);
    parser.on('close', () => {
      const read = file as { fileName: string; chunks: Buffer[] } | null;
      if (read === null) {
        reject(new InputValidationError([{ field: 'file', rule: 'required' }]));
        return;
      }
      resolve({
        fileName: read.fileName,
        bytes: new Uint8Array(Buffer.concat(read.chunks)),
        targets,
      });
    });
    request.pipe(parser);
  });
}
