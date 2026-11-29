import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';

import { useFileFacts } from '../hooks/useFileFacts';
import type { FileAct, FileFact } from '../types/file-facts';
import { FactSection } from './FactSection';
import type { FactSectionKeys, FactView } from './FactSection';

/** Named as literals, so the orphan check can see that the catalogue entries are in use. */
const KEYS: FactSectionKeys = {
  title: 'audit.files.title',
  description: 'audit.files.description',
  loading: 'audit.files.loading',
  emptyTitle: 'audit.files.emptyTitle',
  emptyDescription: 'audit.files.emptyDescription',
  loadMore: 'audit.files.loadMore',
  loadingMore: 'audit.files.loadingMore',
};

/** What each act is called — named in full for the i18n check. */
const ACTS: Readonly<Record<FileAct, string>> = {
  created: 'audit.fileAct.created',
  written: 'audit.fileAct.written',
  moved: 'audit.fileAct.moved',
  copied: 'audit.fileAct.copied',
  deleted: 'audit.fileAct.deleted',
  failed: 'audit.fileAct.failed',
  downloaded: 'audit.fileAct.downloaded',
  restored: 'audit.fileAct.restored',
};

/**
 * "Files" — what the person did to the files of their open folders, from the web: the act, the path,
 * who and when. Never what a file holds: the trail does not keep it (S-196). A minimal section until
 * plan 14 joins it to one timeline (07 · D-13); its failure is said here, and the trail above carries
 * on (S-197).
 */
export function FileFacts(): React.JSX.Element {
  const { t } = useTranslation();
  const facts = useFileFacts();

  return <FactSection keys={KEYS} facts={facts} view={(fact) => fileFactView(fact, t)} />;
}

/** One fact about a file: the act, and the path — or where it went from and to. */
function fileFactView(fact: FileFact, t: TFunction): FactView {
  const act = t(ACTS[fact.act]);

  return {
    title: act,
    label: (at) => t('audit.files.row', { act, path: fact.path, at }),
    body: (
      <span className="font-code text-ui-sm break-all">
        {fact.to === null ? fact.path : t('audit.files.fromTo', { from: fact.path, to: fact.to })}
      </span>
    ),
  };
}
