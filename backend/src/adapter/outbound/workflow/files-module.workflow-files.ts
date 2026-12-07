import type { CreateEntryUseCase, ReadFileUseCase, SaveFileUseCase } from '@application/files';
import type {
  WorkflowFiles,
  WorkflowFileToWrite,
  WorkflowFileWritten,
} from '@application/workflow';
import { UserId } from '@domain/auth';
import type { Logger } from '@shared/logging/logger';

/**
 * The `files` module, as the exchange of workflows reaches it (plan 32, B-32, B-33): its allowlist,
 * its trail, and its rule of never writing over a file without its version (D-31) — a create where
 * nothing is, a save with the version of what is there.
 */
export class FilesModuleWorkflowFiles implements WorkflowFiles {
  constructor(
    private readonly creating: CreateEntryUseCase,
    private readonly saving: SaveFileUseCase,
    private readonly reading: ReadFileUseCase,
    private readonly logger: Logger,
  ) {}

  async write(target: WorkflowFileToWrite): Promise<WorkflowFileWritten> {
    const { userId, workspace, path, text, ifMatch } = target;
    this.logger.debug(
      {
        op: 'workflow.exchange',
        layer: 'adapter',
        workspace,
        path,
        bytes: text.length,
        replaces: ifMatch !== null,
      },
      'a workflow is written into a folder',
    );
    const owner = UserId.create(userId);
    const file = {
      folder: workspace,
      path,
      content: text,
      encoding: 'utf-8',
      bom: false,
      confirmSensitive: false,
    };
    if (ifMatch === null) {
      const created = await this.creating.execute({ ...file, kind: 'file' }, owner);
      return { path: created.path.relative, etag: created.etag?.value ?? '' };
    }
    const saved = await this.saving.execute({ ...file, ifMatch }, owner);
    return { path: saved.path.relative, etag: saved.etag.value };
  }

  async read(userId: string, workspace: string, path: string): Promise<string> {
    this.logger.debug(
      { op: 'workflow.exchange', layer: 'adapter', workspace, path },
      'a workflow is read from a folder',
    );
    const opened = await this.reading.execute(
      { folder: workspace, path, encoding: null, ifNoneMatch: null },
      UserId.create(userId),
    );
    // No version was sent, so the file is always opened whole.
    return opened.kind === 'opened' ? opened.content : '';
  }
}
