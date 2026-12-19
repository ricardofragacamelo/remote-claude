import { useState } from 'react';
import { History } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { TextDiff } from '@/features/editor';
import { Callout } from '@/shared/components/Callout';
import { Button } from '@/shared/components/ui/button';
import type { DraftControl } from '../hooks/useWorkflowDraft';

export interface DraftBannerProps {
  readonly draft: DraftControl;
  /** The text on the editor now — what the draft is compared with. */
  readonly text: string;
  /** The draft's text put in the editor, as one edit of the history (S-84). */
  onRecover(text: string): void;
}

/**
 * The text that did not reach a save (plan 42, B-13, D-09): above the editor, when it opens with a
 * draft — when it was kept, a warning when the version it was written over is not the latest any
 * more (S-85), its differences from the text on screen, and **Recover** or **Discard** (S-83, S-84).
 * The storage of the browser refusing is said here once, and the editor goes on (S-88).
 */
export function DraftBanner({
  draft,
  text,
  onRecover,
}: DraftBannerProps): React.JSX.Element | null {
  const { t, i18n } = useTranslation();
  const [comparing, setComparing] = useState(false);
  const [noticed, setNoticed] = useState(false);
  const offered = draft.offered;
  if (offered === null) {
    return draft.unavailable && !noticed ? (
      <Callout
        icon={History}
        tone="warning"
        title={t('workflowEditor.draft.unavailable')}
        action={
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setNoticed(true);
            }}
          >
            {t('workflowEditor.draft.understood')}
          </Button>
        }
      />
    ) : null;
  }
  const when = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(offered.savedAt);
  return (
    <div className="flex flex-col gap-2 border-b p-2">
      <Callout
        icon={History}
        tone={draft.stale ? 'warning' : 'info'}
        title={t('workflowEditor.draft.found', { when })}
        action={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              aria-expanded={comparing}
              onClick={() => {
                setComparing((open) => !open);
              }}
            >
              {comparing
                ? t('workflowEditor.draft.hideChanges')
                : t('workflowEditor.draft.changes')}
            </Button>
            <Button variant="outline" size="sm" onClick={draft.discard}>
              {t('workflowEditor.draft.discard')}
            </Button>
            <Button
              size="sm"
              onClick={() => {
                const recovered = draft.recover();
                if (recovered !== null) {
                  onRecover(recovered);
                }
              }}
            >
              {t('workflowEditor.draft.recover')}
            </Button>
          </div>
        }
      >
        {draft.stale
          ? t('workflowEditor.draft.stale', { version: offered.baseVersion })
          : t('workflowEditor.draft.explain')}
      </Callout>
      {comparing && (
        <div className="h-64 min-h-0">
          <TextDiff
            original={text}
            modified={offered.text}
            language="yaml"
            originalLabel={t('workflowEditor.draft.current')}
            modifiedLabel={t('workflowEditor.draft.kept')}
          />
        </div>
      )}
    </div>
  );
}
