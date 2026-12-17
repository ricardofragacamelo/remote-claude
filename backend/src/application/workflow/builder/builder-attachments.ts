import { WorkflowBuilderAttachmentError } from '@domain/workflow';
import type { BuilderFiles } from './ports/builder-files.port';

/** The most files one request carries (plan 41, D-03). */
export const ATTACHMENTS_MAX = 5;

/** The largest file, and the most the files of one request add up to, in bytes (D-03). */
export const ATTACHMENT_MAX_BYTES = 64 * 1024;
export const ATTACHMENTS_MAX_BYTES = 192 * 1024;

const KIB = 1024;

/** A file as the prompt carries it: where it is in the folder, and its text. */
export interface BuilderAttachment {
  readonly path: string;
  readonly text: string;
  readonly bytes: number;
}

/**
 * The files a request mentions, read now — again at every turn, as they may have changed on the disk
 * (S-22) —, each once, in the order they were mentioned. The first one refused refuses the request:
 * nothing is sent with a file missing in silence.
 *
 * @throws {WorkflowBuilderAttachmentError} too large, too large together, out of the folder, not a
 *   text, or gone (S-15…S-19, S-23)
 */
export async function readAttachments(
  files: BuilderFiles,
  where: { readonly userId: string; readonly workspace: string },
  paths: readonly string[],
): Promise<readonly BuilderAttachment[]> {
  const attachments: BuilderAttachment[] = [];
  let total = 0;
  for (const path of new Set(paths)) {
    const reading = await files.read(where.userId, where.workspace, path);
    if (reading.kind === 'refused') {
      throw new WorkflowBuilderAttachmentError(
        reading.refusal,
        path,
        reading.refusal === 'tooLarge' ? ATTACHMENT_MAX_BYTES / KIB : null,
      );
    }
    if (reading.bytes > ATTACHMENT_MAX_BYTES) {
      throw new WorkflowBuilderAttachmentError('tooLarge', path, ATTACHMENT_MAX_BYTES / KIB);
    }
    total += reading.bytes;
    if (total > ATTACHMENTS_MAX_BYTES) {
      throw new WorkflowBuilderAttachmentError('totalTooLarge', path, ATTACHMENTS_MAX_BYTES / KIB);
    }
    attachments.push({ path, text: reading.text, bytes: reading.bytes });
  }
  return attachments;
}
