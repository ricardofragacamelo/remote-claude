import { useTranslation } from 'react-i18next';
import type { WorkflowBuilderFinding } from '@remote-claude/contracts';

import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/utils';
import { SEVERITY_LOOKS, bySeverity } from '../lib/findings';

/**
 * What a review found (plan 41, B-13; D-10): grouped by how serious, the worst first; one in a step
 * leads to it. None found is said, never an empty list (S-27).
 */
export function FindingsList({
  findings,
  onSee,
}: {
  readonly findings: readonly WorkflowBuilderFinding[];
  onSee(step: string): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  if (findings.length === 0) {
    return (
      <p role="status" className="text-ui-sm text-success">
        {t('workflowEditor.findings.none')}
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      {bySeverity(findings).map((group) => {
        const { icon: Icon, tone, key } = SEVERITY_LOOKS[group.severity];
        const title = t(key, { count: group.findings.length });
        return (
          <section key={group.severity} aria-label={title} className="flex flex-col gap-1">
            <h4 className={cn('flex items-center gap-1.5 text-ui-sm font-ui-strong', tone)}>
              <Icon aria-hidden className="size-4" />
              {title}
            </h4>
            <ul className="flex flex-col gap-1">
              {group.findings.map((finding, index) => (
                <li
                  key={`${String(index)}:${finding.text}`}
                  className="flex flex-wrap items-start gap-2 rounded-md border px-2 py-1.5 text-ui-sm"
                >
                  <span className="min-w-0 flex-1">
                    {finding.step !== null && (
                      <span className="mr-1.5 font-mono text-ui-xs text-muted-foreground">
                        {finding.step}
                      </span>
                    )}
                    {finding.text}
                  </span>
                  {finding.step !== null && (
                    <Button
                      size="sm"
                      variant="outline"
                      aria-label={t('workflowEditor.findings.seeStep', { step: finding.step })}
                      onClick={() => {
                        onSee(String(finding.step));
                      }}
                    >
                      {t('workflowEditor.findings.see')}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
