import { useTranslation } from 'react-i18next';

import type { TextCheck } from '../hooks/useWorkflowValidation';

/**
 * What the editor says of the text above it (plan 36, B-13): it does not read, and the drawing is the
 * last one that read (S-63); it does not follow the format; the backend could not be asked — offline
 * (S-66) or past the ceiling of a text (S-67). Nothing while all is well.
 */
export function TextNotice({ check }: { readonly check: TextCheck }): React.JSX.Element | null {
  const { t } = useTranslation();
  if (check.failure !== null) {
    return (
      <p role="alert" className="border-b px-2 py-1 text-ui-sm text-warning">
        {t(check.failure.messageKey, check.failure.params)}
      </p>
    );
  }
  if (check.stale === null) {
    return null;
  }
  return (
    <p role="status" className="border-b px-2 py-1 text-ui-sm text-warning">
      {t(
        check.stale === 'unreadable'
          ? 'workflowEditor.text.unreadable'
          : 'workflowEditor.text.format',
      )}
    </p>
  );
}
