import { CircleAlert, Info, TriangleAlert } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { WorkflowBuilderFinding } from '@remote-claude/contracts';

/** How serious a finding is, as this build draws it. */
export type Severity = 'high' | 'medium' | 'low';

/** The severities, the worst first — the order of the groups. */
export const SEVERITIES: readonly Severity[] = ['high', 'medium', 'low'];

/** How each severity is drawn: icon, word and colour, always the three. */
export const SEVERITY_LOOKS: Readonly<
  Record<Severity, { readonly icon: LucideIcon; readonly tone: string; readonly key: string }>
> = {
  high: { icon: CircleAlert, tone: 'text-destructive', key: 'workflowEditor.findings.high' },
  medium: { icon: TriangleAlert, tone: 'text-warning', key: 'workflowEditor.findings.medium' },
  low: { icon: Info, tone: 'text-muted-foreground', key: 'workflowEditor.findings.low' },
};

/** The severity of [finding] — one this build does not know is drawn as the least (plan 41, S-07). */
export function severityOf(finding: WorkflowBuilderFinding): Severity {
  return SEVERITIES.find((severity) => severity === finding.severity) ?? 'low';
}

/** The findings by how serious they are, the worst first; a group with none is left out (S-73). */
export function bySeverity(findings: readonly WorkflowBuilderFinding[]): readonly {
  readonly severity: Severity;
  readonly findings: readonly WorkflowBuilderFinding[];
}[] {
  return SEVERITIES.map((severity) => ({
    severity,
    findings: findings.filter((finding) => severityOf(finding) === severity),
  })).filter((group) => group.findings.length > 0);
}
