import { forwardRef } from 'react';
import {
  ChevronDown,
  ChevronUp,
  CircleAlert,
  EyeOff,
  Sparkles,
  TriangleAlert,
  Wand2,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { WorkflowAction, WorkflowGraph, WorkflowIssue } from '@remote-claude/contracts';

import { IconButton } from '@/shared/components/IconButton';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/utils';
import { catalogText } from '../lib/catalog-text';
import { fixable, helpOf, issueKey, placeOf } from '../lib/problems';

export interface ProblemsPanelProps {
  readonly errors: readonly WorkflowIssue[];
  readonly graph: WorkflowGraph;
  readonly actions: readonly WorkflowAction[];
  /** Folded to its heading (D-05). */
  readonly open: boolean;
  onToggle(): void;
  /** A click on a problem: the text goes to its line, the drawing to its step (S-72). */
  onGo(issue: WorkflowIssue): void;
  /** The certain correction of one problem, and of all of them at once (S-73, S-74). */
  onFix(issue: WorkflowIssue): void;
  onFixAll(): void;
  /** The problems handed to the assistant, the request ready in its box (S-78). */
  onAsk(): void;
  /** The text is ready to be corrected — not while its editor still loads (plan 39). */
  readonly ready?: boolean;
  /** The warnings, below the errors — the ones ignored in this session left out (plan 42, B-14). */
  readonly warnings?: readonly WorkflowIssue[];
  /** "Ignore in this session": the warning leaves until the page reloads (S-92). */
  onIgnore?(issue: WorkflowIssue): void;
}

/** One problem: where, what, the help of its field, and its correction when it has one (S-71). */
function Problem({
  issue,
  props,
  warning = false,
}: {
  readonly issue: WorkflowIssue;
  readonly props: ProblemsPanelProps;
  readonly warning?: boolean;
}): React.JSX.Element {
  const { t } = useTranslation();
  const place = placeOf(issue);
  const help = helpOf(place, props.graph, props.actions);
  const Icon = warning ? TriangleAlert : CircleAlert;
  return (
    <li className="flex items-start gap-2 border-b px-2 py-1.5 last:border-b-0">
      <Icon
        aria-label={t(
          warning ? 'workflowEditor.problems.warning' : 'workflowEditor.problems.error',
        )}
        className={cn('mt-0.5 size-4 shrink-0', warning ? 'text-warning' : 'text-destructive')}
      />
      <button
        type="button"
        className="flex min-w-0 flex-1 flex-col items-start gap-0.5 rounded text-left hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
        onClick={() => {
          props.onGo(issue);
        }}
      >
        <span className="flex flex-wrap items-center gap-1.5 text-ui-xs text-muted-foreground">
          {issue.line !== null && (
            <span className="rounded bg-muted px-1 font-code">
              {t('workflowEditor.problems.line', { line: issue.line })}
            </span>
          )}
          {place.step !== null && (
            <span>{t('workflowEditor.problems.step', { step: place.step })}</span>
          )}
          {place.field !== null && <span className="font-code">{place.field}</span>}
        </span>
        <span className="text-ui">{t(issue.messageKey, issue.params)}</span>
        {help !== null && (
          <span className="text-ui-sm text-muted-foreground">
            {catalogText(t, help.helpKey)}
            {help.example !== null && (
              <>
                {' '}
                {t('workflowEditor.problems.example')}{' '}
                <code className="font-code">{help.example}</code>
              </>
            )}
          </span>
        )}
      </button>
      <ProblemActions issue={issue} props={props} warning={warning} />
    </li>
  );
}

/** What can be done about a problem: its correction, and — a warning — ignoring it for now. */
function ProblemActions({
  issue,
  props,
  warning,
}: {
  readonly issue: WorkflowIssue;
  readonly props: ProblemsPanelProps;
  readonly warning: boolean;
}): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <>
      {fixable(issue) && (
        <Button
          variant="outline"
          size="sm"
          className="shrink-0 gap-1"
          disabled={props.ready === false}
          onClick={() => {
            props.onFix(issue);
          }}
        >
          <Wand2 aria-hidden className="size-3.5" />
          {t('workflowEditor.problems.fix')}
        </Button>
      )}
      {warning && props.onIgnore !== undefined && (
        <Button
          variant="ghost"
          size="sm"
          className="shrink-0 gap-1"
          onClick={() => {
            props.onIgnore?.(issue);
          }}
        >
          <EyeOff aria-hidden className="size-3.5" />
          {t('workflowEditor.problems.ignore')}
        </Button>
      )}
    </>
  );
}

/** The warnings, under their own heading below the errors (plan 42, B-14, S-90). */
function Warnings({ props }: { readonly props: ProblemsPanelProps }): React.JSX.Element | null {
  const { t } = useTranslation();
  const warnings = props.warnings ?? [];
  if (warnings.length === 0) {
    return null;
  }
  return (
    <>
      {/* With no error, the heading of the panel already counts them. */}
      {props.errors.length > 0 && (
        <li className="bg-warning/10 px-2 py-1 text-ui-xs font-ui-strong text-warning">
          {t('workflowEditor.problems.warnings', { count: warnings.length })}
        </li>
      )}
      {warnings.map((issue) => (
        <Problem key={issueKey(issue)} issue={issue} props={props} warning />
      ))}
    </>
  );
}

/**
 * The problems of the text (plan 36, B-12; plan 39, B-15; D-17…D-19): each with its line, its step,
 * its field and the help of the field; a click takes the text and the drawing to it. What has a
 * certain correction is corrected by a click — one, or all at once —; what has not goes to the
 * assistant. Folded to its heading, which still counts them.
 */
export const ProblemsPanel = forwardRef<HTMLElement, ProblemsPanelProps>(
  function ProblemsPanel(props, ref): React.JSX.Element | null {
    const { t } = useTranslation();
    const warnings = props.warnings ?? [];
    if (props.errors.length === 0 && warnings.length === 0) {
      return null;
    }
    const fixes = props.errors.filter(fixable).length;
    return (
      <section
        ref={ref}
        tabIndex={-1}
        aria-label={t('workflowEditor.problems.title')}
        className="flex max-h-[40%] min-h-0 flex-col border-t bg-background outline-none"
      >
        <div className="flex flex-wrap items-center gap-2 border-b bg-sidebar px-2 py-1">
          <h3 className="text-ui-sm font-ui-strong">
            {props.errors.length === 0
              ? t('workflowEditor.problems.onlyWarnings', { count: warnings.length })
              : t('workflowEditor.problems.heading', { count: props.errors.length })}
          </h3>
          <div className="ml-auto flex items-center gap-1">
            {fixes > 0 && (
              <Button
                variant="outline"
                size="sm"
                className="gap-1"
                disabled={props.ready === false}
                onClick={props.onFixAll}
              >
                <Wand2 aria-hidden className="size-3.5" />
                {t('workflowEditor.problems.fixAll', { count: fixes })}
              </Button>
            )}
            <Button variant="outline" size="sm" className="gap-1" onClick={props.onAsk}>
              <Sparkles aria-hidden className="size-3.5" />
              {t('workflowEditor.problems.ask')}
            </Button>
            <IconButton
              icon={props.open ? ChevronDown : ChevronUp}
              label={t(
                props.open ? 'workflowEditor.problems.fold' : 'workflowEditor.problems.unfold',
              )}
              aria-expanded={props.open}
              onClick={props.onToggle}
            />
          </div>
        </div>
        {props.open && (
          <ul className="min-h-0 overflow-y-auto">
            {props.errors.map((issue) => (
              <Problem key={issueKey(issue)} issue={issue} props={props} />
            ))}
            <Warnings props={props} />
          </ul>
        )}
      </section>
    );
  },
);
