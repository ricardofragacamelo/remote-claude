import { describe, expect, it } from 'vitest';

import type { ReadFileUseCase } from '@application/files';
import { FilesModuleBuilderFiles } from '@adapter/outbound/workflow/files-module.builder-files';
import {
  FileNotAFileError,
  FileNotFoundError,
  FileNotTextError,
  FileTooLargeError,
} from '@domain/files';
import { WorkspaceNotAllowedError } from '@domain/workspace';
import { RecordingLogger } from '../../../../support/fakes/recording-logger';

function files(answer: () => Promise<unknown>) {
  const log = new RecordingLogger();
  const reading = { execute: answer } as Pick<ReadFileUseCase, 'execute'>;
  return { log, files: new FilesModuleBuilderFiles(reading, log.logger) };
}
const read = (answer: () => Promise<unknown>) =>
  files(answer).files.read('auth|owner', '/srv/app', 'a.txt');

describe('the files of the folder, for the assistant — plan 41, B-04', () => {
  it('reads the text and its size, and logs the path and the size only — S-20', async () => {
    const { log, files: source } = files(() =>
      Promise.resolve({ kind: 'opened', content: 'a secret', size: 8 }),
    );
    await expect(source.read('auth|owner', '/srv/app', 'a.txt')).resolves.toEqual({
      kind: 'read',
      text: 'a secret',
      bytes: 8,
    });
    expect(log.withOp('workflow.builder.attachment')).toEqual([
      expect.objectContaining({ path: 'a.txt', bytes: 8 }),
    ]);
    expect(JSON.stringify(log.lines)).not.toContain('a secret');
  });

  it.each([
    ['too large', new FileTooLargeError('a.txt', 9, 1, 'bytes'), 'tooLarge'],
    ['out of the folder', new WorkspaceNotAllowedError('/etc/passwd'), 'outside'],
    ['not there', new FileNotFoundError('a.txt'), 'missing'],
    ['a binary', new FileNotTextError('a.txt', 'binary'), 'notText'],
    ['a folder', new FileNotAFileError('a.txt'), 'notText'],
  ])('answers a file %s as a refusal — S-17…S-19', async (_, error, refusal) => {
    await expect(read(() => Promise.reject(error))).resolves.toEqual({ kind: 'refused', refusal });
  });

  it('lets a failure that is not the file’s through', async () => {
    await expect(read(() => Promise.reject(new Error('disk')))).rejects.toThrow('disk');
    await expect(
      read(() => Promise.reject(Object.assign(new Error('full'), { code: 'STORAGE_FULL' }))),
    ).rejects.toThrow('full');
  });

  it('takes a version it never asked about as a file that is not there', async () => {
    await expect(read(() => Promise.resolve({ kind: 'notModified' }))).resolves.toEqual({
      kind: 'refused',
      refusal: 'missing',
    });
  });
});
