import {
  ChevronRight,
  FilePen,
  FileText,
  InfinityIcon,
  SquareTerminal,
  Wrench,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { kindShortName } from '@/shared/lib/tool-label';
import { reviewOf } from '../lib/activation-review';
import type { ActivationReview, Grant, StepReview, UnsetLimit } from '../lib/activation-review';
import type { SensitiveKind, SensitiveLine } from '../lib/sensitive';

/** What each kind of highlighted line is called — named in full so the i18n check sees each key. */
const KINDS: Readonly<Record<SensitiveKind, string>> = {
  autonomy: 'workflow.activationKind.autonomy',
  allow: 'workflow.activationKind.allow',
  session: 'workflow.activationKind.session',
  command: 'workflow.activationKind.command',
  notify: 'workflow.activationKind.notify',
  folder: 'workflow.activationKind.folder',
  engine: 'workflow.activationKind.engine',
  mail: 'workflow.activationKind.mail',
  webhook: 'workflow.activationKind.webhook',
  content: 'workflow.activationKind.content',
  schedule: 'workflow.activationKind.schedule',
};

/** The grants a reviewer looks for first, in the order of what they can do. */
const GROUPS: readonly (readonly [kind: string | null, title: string, icon: LucideIcon])[] = [
  [null, 'workflow.activation.runs', SquareTerminal],
  ['shell', 'workflow.activation.shell', SquareTerminal],
  ['file.edit', 'workflow.activation.edits', FilePen],
  ['file.read', 'workflow.activation.reads', FileText],
];

/** What a run without each limit does — named in full so the i18n check sees each key. */
const UNLIMITED: Readonly<Record<UnsetLimit, string>> = {
  timeout: 'workflow.activation.noTimeLimit',
  maxCostUsd: 'workflow.activation.noCostLimit',
};

const GROUPED: ReadonlySet<string | null> = new Set(GROUPS.map(([kind]) => kind));

/**
 * What a version hands out (plan 32, S-189; plan 36, D-52): every grant once, by what it can do, and
 * then each step with the very lines of the text it comes from, a click away.
 */
export function ActivationSummary({
  text,
  onLine,
}: {
  readonly text: string;
  /** A line of the text a click goes to — the panel of permissions of the editor (plan 42, S-109). */
  onLine?(line: number): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const heading = useId();
  const review = reviewOf(text);

  return (
    <section aria-labelledby={heading} className="flex flex-col gap-3">
      <h3 id={heading} className="text-ui font-semibold">
        {t('workflow.activation.sensitive')}
      </h3>
      {review.steps.length === 0 ? (
        <p className="text-ui-sm text-muted-foreground">
          {t('workflow.activation.nothingSensitive')}
        </p>
      ) : (
        <>
          <Grants review={review} />
          {review.unlimited.map((limit) => (
            <p key={limit} className="flex items-center gap-1.5 text-ui-sm">
              <InfinityIcon className="size-4 shrink-0 text-warning" aria-hidden />
              {t(UNLIMITED[limit])}
            </p>
          ))}
          <h4 className="text-ui-sm font-medium text-muted-foreground">
            {t('workflow.activation.bySteps')}
          </h4>
          <ul className="divide-y divide-border rounded-md border border-border">
            {review.steps.map((step) => (
              <li key={step.name ?? ''}>
                <StepRow step={step} onLine={onLine} />
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/** Everything done without asking, once each, however many steps repeat it. */
function Grants({ review }: { readonly review: ActivationReview }): React.JSX.Element | null {
  const { t } = useTranslation();
  const others = review.grants.filter(({ kind }) => !GROUPED.has(kind));
  if (review.grants.length === 0 && review.unread.length === 0) {
    return null;
  }
  return (
    <dl className="flex flex-col gap-3 rounded-md border border-warning bg-card p-3">
      {GROUPS.map(([kind, title, icon]) => (
        <GrantGroup
          key={title}
          title={t(title)}
          icon={icon}
          scopes={review.grants.filter((grant) => grant.kind === kind).map(({ scope }) => scope)}
        />
      ))}
      <GrantGroup
        title={t('workflow.activation.others')}
        icon={Wrench}
        scopes={[
          ...others.map((grant: Grant) => `${kindShortName(grant.kind, t)}: ${grant.scope}`),
          ...review.unread.map((line) => line.text),
        ]}
      />
    </dl>
  );
}

interface GrantGroupProps {
  readonly title: string;
  readonly icon: LucideIcon;
  readonly scopes: readonly string[];
}

function GrantGroup({ title, icon: Icon, scopes }: GrantGroupProps): React.JSX.Element | null {
  if (scopes.length === 0) {
    return null;
  }
  return (
    <div className="flex flex-col gap-1.5">
      <dt className="flex items-center gap-1.5 text-ui-sm font-medium">
        <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        {title}
      </dt>
      <dd className="flex flex-wrap gap-1.5 pl-5.5">
        {scopes.map((scope) => (
          <code key={scope} className="rounded bg-muted px-1.5 py-0.5 text-ui-sm break-all">
            {scope}
          </code>
        ))}
      </dd>
    </div>
  );
}

/** One step: what it is at a glance, and its lines — with their numbers — once opened. */
function StepRow({
  step,
  onLine,
}: {
  readonly step: StepReview;
  onLine?: ((line: number) => void) | undefined;
}): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <details className="group">
      <summary className="flex min-h-touch cursor-pointer list-none flex-wrap items-center gap-x-2 gap-y-1 px-3 py-1.5 text-ui-sm hover:bg-accent md:min-h-8 [&::-webkit-details-marker]:hidden">
        <ChevronRight
          className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90"
          aria-hidden
        />
        <span className="font-medium">{step.name ?? t('workflow.activation.wholeWorkflow')}</span>
        {step.action !== null && <code className="text-muted-foreground">{step.action}</code>}
        <span className="ml-auto flex items-center gap-2 text-muted-foreground">
          {step.grants > 0 && (
            <span>{t('workflow.activation.grants', { amount: step.grants })}</span>
          )}
          {step.permissions !== null && (
            <code className="rounded border border-warning px-1.5 text-foreground">
              {step.permissions}
            </code>
          )}
        </span>
      </summary>
      <ul className="flex flex-col gap-1 border-t border-border bg-muted/40 px-3 py-2 text-ui-sm">
        {step.lines.map((line) => (
          <SourceLine key={line.line} line={line} onLine={onLine} />
        ))}
      </ul>
    </details>
  );
}

/** A line of the text as it is written, with what it does and where it is. */
function SourceLine({
  line,
  onLine,
}: {
  readonly line: SensitiveLine;
  onLine?: ((line: number) => void) | undefined;
}): React.JSX.Element {
  const { t } = useTranslation();
  const where = t('workflow.activation.line', { line: line.line });
  return (
    <li data-kind={line.kind} className="grid grid-cols-[4.5rem_8rem_1fr] gap-x-2">
      {onLine === undefined ? (
        <span className="text-muted-foreground">{where}</span>
      ) : (
        <button
          type="button"
          className="text-left text-primary underline-offset-2 hover:underline"
          onClick={() => {
            onLine(line.line);
          }}
        >
          {where}
        </button>
      )}{' '}
      <span>{t(KINDS[line.kind])}</span> <code className="break-all">{line.text}</code>
    </li>
  );
}
