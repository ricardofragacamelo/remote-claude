import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/components/ui/button';
import type { SaveState } from '../hooks/useSaveWorkflow';

/**
 * What the editor says of saving (plan 36, B-18): the version saved (S-84), nothing changed (S-85), a
 * failure; and — before any save is tried — a newer version saved elsewhere, with the way to open it
 * (S-89).
 */
export function SaveNotice({
  state,
  newer,
  onOpenNewer,
}: {
  readonly state: SaveState;
  readonly newer: boolean;
  onOpenNewer(): void;
}): React.JSX.Element | null {
  const { t } = useTranslation();
  if (newer) {
    return (
      <p
        role="alert"
        className="flex items-center gap-2 border-b bg-warning/10 px-3 py-1 text-ui-sm"
      >
        {t('workflowEditor.save.newer')}
        <Button variant="outline" onClick={onOpenNewer}>
          {t('workflowEditor.save.openNewer')}
        </Button>
      </p>
    );
  }
  if (state.kind === 'saved') {
    return (
      <p role="status" className="border-b px-3 py-1 text-ui-sm">
        {t('workflowEditor.save.saved', { version: state.version })}
      </p>
    );
  }
  if (state.kind === 'unchanged') {
    return (
      <p role="status" className="border-b px-3 py-1 text-ui-sm">
        {t('workflowEditor.save.unchanged')}
      </p>
    );
  }
  return state.kind === 'failed' ? (
    <p role="alert" className="border-b px-3 py-1 text-ui-sm text-destructive">
      {t(state.error.messageKey, state.error.params)}
    </p>
  ) : null;
}
