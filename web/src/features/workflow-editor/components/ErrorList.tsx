import { useTranslation } from 'react-i18next';
import type { WorkflowIssue } from '@remote-claude/contracts';

import { Button } from '@/shared/components/ui/button';

export interface ErrorListProps {
  readonly errors: readonly WorkflowIssue[];
  /** A click on an error: the text goes to its line, the drawing to its step (S-59). */
  onGo(issue: WorkflowIssue): void;
}

/**
 * The errors of the validation, in the order of the text (plan 36, B-12): each with its line and its
 * message; a click takes the text and the drawing to it. An error of a field at the top — `limits` —
 * marks no step (S-60).
 */
export function ErrorList({ errors, onGo }: ErrorListProps): React.JSX.Element | null {
  const { t } = useTranslation();
  if (errors.length === 0) {
    return null;
  }
  return (
    <section aria-label={t('workflowEditor.errors.title')} className="border-t p-2 text-ui-sm">
      <h2 className="font-ui-strong">
        {t('workflowEditor.errors.heading', { count: errors.length })}
      </h2>
      <ul className="flex flex-col gap-1">
        {errors.map((issue) => (
          <li key={`${issue.path}:${issue.messageKey}:${String(issue.line)}`}>
            <Button
              variant="outline"
              className="h-auto w-full justify-start whitespace-normal py-1 text-left"
              onClick={() => {
                onGo(issue);
              }}
            >
              {issue.line === null
                ? t(issue.messageKey, issue.params)
                : t('workflowEditor.errors.atLine', {
                    line: issue.line,
                    message: t(issue.messageKey, issue.params),
                  })}
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
