import type { ReadFileUseCase } from '@application/files';
import type { BuilderFileReading, BuilderFiles } from '@application/workflow';
import { UserId } from '@domain/auth';
import type { Logger } from '@shared/logging/logger';

/** What each refusal of the `files` module means for an attachment (plan 41, D-03). */
const REFUSALS: Readonly<
  Record<string, Extract<BuilderFileReading, { kind: 'refused' }>['refusal']>
> = {
  FILE_TOO_LARGE: 'tooLarge',
  // It climbs out of the folder, or a link in it does.
  WORKSPACE_NOT_ALLOWED: 'outside',
  // An absolute path, a backslash, a NUL: never a path of the folder.
  INVALID_INPUT: 'outside',
  FILE_NOT_FOUND: 'missing',
  FILE_NOT_TEXT: 'notText',
  FILE_NOT_A_FILE: 'notText',
  FILE_ACCESS_DENIED: 'notText',
  FILE_OPERATION_INVALID: 'notText',
};

/**
 * The files a request of the assistant mentions, read through the `files` module (plan 41, B-04): its
 * allowlist, its fence on the real path and the open descriptor, its rule of what is text.
 */
export class FilesModuleBuilderFiles implements BuilderFiles {
  constructor(
    private readonly reading: Pick<ReadFileUseCase, 'execute'>,
    private readonly logger: Logger,
  ) {}

  async read(userId: string, workspace: string, path: string): Promise<BuilderFileReading> {
    const fields = { op: 'workflow.builder.attachment', layer: 'adapter', workspace, path };
    try {
      const opened = await this.reading.execute(
        { folder: workspace, path, encoding: null, ifNoneMatch: null },
        UserId.create(userId),
      );
      if (opened.kind === 'notModified') {
        return { kind: 'refused', refusal: 'missing' };
      }
      this.logger.debug({ ...fields, bytes: opened.size }, 'a file is read for the assistant');
      return { kind: 'read', text: opened.content, bytes: opened.size };
    } catch (error) {
      const code = (error as { code?: unknown }).code;
      const refusal = typeof code === 'string' ? REFUSALS[code] : undefined;
      this.logger.debug(
        { ...fields, refusal: refusal ?? null, err: error },
        'a file was not read for the assistant',
      );
      if (refusal === undefined) {
        throw error;
      }
      return { kind: 'refused', refusal };
    }
  }
}
