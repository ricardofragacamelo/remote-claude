import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/components/ui/button';

export interface NewEntriesNoticeProps {
  readonly added: number;
  readonly stale: boolean;
  onShow(): void;
}

/**
 * "N new" at the top of the list (plan 14, B-24, S-106): it never moves the scroll; a click starts the
 * list again from a fresh snapshot, with nothing on screen twice.
 */
export function NewEntriesNotice({
  added,
  stale,
  onShow,
}: NewEntriesNoticeProps): React.JSX.Element | null {
  const { t } = useTranslation();
  if (added === 0 && !stale) {
    return null;
  }
  return (
    <div
      role="status"
      className="flex items-center justify-between rounded border border-primary/40 bg-primary/5 px-3 py-1 text-ui-sm"
    >
      <span>{stale ? t('audit.live.stale') : t('audit.live.added', { count: added })}</span>
      <Button variant="outline" onClick={onShow}>
        {t('audit.live.show')}
      </Button>
    </div>
  );
}
