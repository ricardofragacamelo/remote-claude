import { Readable } from 'node:stream';

import { describe, expect, it } from 'vitest';
import type { Request } from 'express';

import { readImportUpload } from '@adapter/inbound/http/workflow/import-upload.reader';
import { FilesModuleWorkflowFiles } from '@adapter/outbound/workflow/files-module.workflow-files';
import type { CreateEntryUseCase, ReadFileUseCase, SaveFileUseCase } from '@application/files';
import { InputValidationError } from '@shared/errors/input-validation.error';
import { RecordingLogger } from '../../../../../support/fakes/recording-logger';

const BOUNDARY = 'xYz';

/** A request whose body is the multipart of [parts]. */
function request(parts: string[], boundary = BOUNDARY): Request {
  const body = `${parts.map((part) => `--${boundary}\r\n${part}\r\n`).join('')}--${boundary}--\r\n`;
  const stream = Readable.from([Buffer.from(body)]) as unknown as Request;
  Object.assign(stream, {
    headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
  });
  return stream;
}

const file = (name: string, fileName: string, content: string) =>
  `Content-Disposition: form-data; name="${name}"; filename="${fileName}"\r\nContent-Type: application/octet-stream\r\n\r\n${content}`;
const field = (name: string, value: string) =>
  `Content-Disposition: form-data; name="${name}"\r\n\r\n${value}`;

describe('the file of a multipart import — plan 32, B-33', () => {
  it('keeps the file part and the targets, and nothing of any other part', async () => {
    const upload = await readImportUpload(
      request([
        field('other', 'x'),
        file('attachment', 'skip.yaml', 'ignored'),
        field('targets', '{"a.yaml":"new"}'),
        file('file', 'a.yaml', 'name: a'),
      ]),
      1_024,
    );

    expect(upload).toEqual({
      fileName: 'a.yaml',
      bytes: new Uint8Array(Buffer.from('name: a')),
      targets: '{"a.yaml":"new"}',
    });
  });

  it('refuses a body with no file, and one that is not multipart', async () => {
    await expect(readImportUpload(request([field('targets', '{}')]), 1_024)).rejects.toBeInstanceOf(
      InputValidationError,
    );
    const cut = Readable.from([
      Buffer.from(`--${BOUNDARY}\r\n${file('file', 'a.yaml', 'name: a')}`),
    ]) as unknown as Request;
    Object.assign(cut, {
      headers: { 'content-type': `multipart/form-data; boundary=${BOUNDARY}` },
    });
    await expect(readImportUpload(cut, 1_024)).rejects.toMatchObject({
      details: [{ field: 'file', rule: 'multipart' }],
    });
  });
});

describe('the files of the exchange, through the files module — plan 32, B-32, B-33', () => {
  it('says an empty version when the folder gave none, and an empty text when it did not open the file', async () => {
    const files = new FilesModuleWorkflowFiles(
      {
        execute: () => Promise.resolve({ path: { relative: 'a.yaml' }, etag: null }),
      } as unknown as CreateEntryUseCase,
      {} as SaveFileUseCase,
      { execute: () => Promise.resolve({ kind: 'notModified' }) } as unknown as ReadFileUseCase,
      new RecordingLogger().logger,
    );

    expect(
      await files.write({
        userId: 'auth|owner',
        workspace: '/w',
        path: 'a.yaml',
        text: 't',
        ifMatch: null,
      }),
    ).toEqual({ path: 'a.yaml', etag: '' });
    expect(await files.read('auth|owner', '/w', 'a.yaml')).toBe('');
  });
});
