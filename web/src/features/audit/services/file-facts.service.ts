import { FILE_ACTS } from '../types/file-facts';
import type { FileAct, FileFact, FileFactPage } from '../types/file-facts';
import { fetchAccountFacts } from './account-facts.service';
import type { AccountFactDto } from './account-facts.service';

function actOf(kind: string): FileAct | null {
  const act = kind.slice('file.'.length);
  return (FILE_ACTS as readonly string[]).includes(act) ? (act as FileAct) : null;
}

/** A fact as the screen knows it — sizes and hashes stay behind, and there is never content. */
function toFileFact(event: AccountFactDto): FileFact | null {
  const act = actOf(event.kind);

  if (act === null) {
    return null;
  }

  const to = event.details?.['to'];

  return {
    id: event.id,
    act,
    path: event.subjectLabel,
    to: typeof to === 'string' ? to : null,
    at: event.at,
  };
}

/**
 * One page of the caller's facts about files, newest first — `GET /audit-events?kind=file.`
 * ([07 · D-13](../../../../../docs/plans/07-explorer-and-editor/decisions.md#d-13--onde-os-fatos-de-arquivo-aparecem-na-trilha)).
 */
export function fetchFileFacts(cursor: string | null): Promise<FileFactPage> {
  return fetchAccountFacts('file.', cursor, toFileFact);
}
