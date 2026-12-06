import { createElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { AuditInvocation } from '@remote-claude/contracts';

import { agoFrom } from '@/shared/lib/relative-time';
import { folderName } from '@/shared/lib/folder-name';
import { toolLabelText } from '@/shared/lib/tool-label';
import { cn } from '@/shared/lib/utils';
import { DECISION_CHIP_KEYS, OUTCOME_CHIP_KEYS } from '../lib/audit-labels';
import { durationText } from '../lib/story';
import { kindIcon, subjectAtAGlance } from '../lib/tool-kinds';

/** Which chip a decision is: by whom, or how, it was taken. */
export function decisionChipOf(
  decision: AuditInvocation['decision'],
): keyof typeof DECISION_CHIP_KEYS {
  if (decision.state === 'allowed') {
    if (decision.auto !== true) {
      return 'allowedByYou';
    }
    return decision.ruleId === null ? 'allowedAuto' : 'allowedByRule';
  }
  if (decision.state === 'denied') {
    return decision.auto === true ? 'unanswered' : 'denied';
  }
  return decision.state;
}

/** A part of a row, of one invocation. */
interface InvocationProps {
  readonly invocation: AuditInvocation;
}

/** How a chip stands out: a refusal or a failure, something still running, or neither. */
type ChipTone = 'danger' | 'active' | 'plain';

/**
 * A border says the tone, never a tinted background: the red on its own tint fell under 4.5:1 at the
 * size of a chip (axe, plan 14, S-143).
 */
const TONE_CLASSES: Readonly<Record<ChipTone, string>> = {
  danger: 'border border-destructive text-destructive',
  active: 'border border-primary text-primary',
  plain: 'border border-border text-foreground',
};

/** The outcomes that stand out; every other one is plain. */
const OUTCOME_TONES: Readonly<Partial<Record<AuditInvocation['outcome']['state'], ChipTone>>> = {
  failed: 'danger',
  refused: 'danger',
  running: 'active',
};

function Chip({
  tone,
  children,
}: {
  readonly tone: ChipTone;
  readonly children: React.ReactNode;
}): React.JSX.Element {
  return (
    <span
      className={cn('inline-flex rounded px-1.5 py-0.5 text-ui-xs font-ui', TONE_CLASSES[tone])}
    >
      {children}
    </span>
  );
}

/** The chip of a decision — sem pergunta, permitida por você, por regra, negada, sem resposta (B-19). */
export function DecisionChip({ invocation }: InvocationProps): React.JSX.Element {
  const { t } = useTranslation();
  const { state } = invocation.decision;

  return (
    <Chip tone={state === 'denied' ? 'danger' : 'plain'}>
      {t(DECISION_CHIP_KEYS[decisionChipOf(invocation.decision)])}
    </Chip>
  );
}

/** The chip of an outcome — concluiu, falhou, interrompida, em execução, não concluiu, não registrado. */
export function OutcomeChip({ invocation }: InvocationProps): React.JSX.Element {
  const { t } = useTranslation();
  const { state } = invocation.outcome;

  return <Chip tone={OUTCOME_TONES[state] ?? 'plain'}>{t(OUTCOME_CHIP_KEYS[state])}</Chip>;
}

/** The tool of a row: its icon by kind, its translated label, and the subject at a glance (B-16). */
export function ToolCell({ invocation }: InvocationProps): React.JSX.Element {
  const { t } = useTranslation();
  const glance = subjectAtAGlance(invocation.kind, invocation.subject, invocation.input, t);
  const label = toolLabelText(
    {
      kind: invocation.kind,
      label: {
        messageKey: invocation.label.messageKey,
        params: textParams(invocation.label.params),
      },
    },
    t,
  );

  return (
    <span className="flex min-w-0 items-center gap-2">
      {createElement(kindIcon(invocation.kind), {
        'aria-hidden': true,
        className: 'size-4 shrink-0 text-muted-foreground',
      })}
      <span className="flex min-w-0 flex-col">
        <span className="truncate font-ui text-ui-xs text-muted-foreground">{label}</span>
        <span className="truncate font-mono text-ui-sm" title={glance}>
          {glance}
        </span>
      </span>
    </span>
  );
}

/** The params of a label the server built, strings and numbers only. */
function textParams(params: Readonly<Record<string, unknown>>): Record<string, string | number> {
  return Object.fromEntries(
    Object.entries(params).filter(
      (entry): entry is [string, string | number] =>
        typeof entry[1] === 'string' || typeof entry[1] === 'number',
    ),
  );
}

/** The folder of a row — its short name, the whole path in the tooltip; or "not recorded". */
export function FolderCell({ folder }: { readonly folder: string | null }): React.JSX.Element {
  const { t } = useTranslation();
  return folder === null ? (
    <span className="text-muted-foreground">{t('audit.row.noFolder')}</span>
  ) : (
    <span className="truncate" title={folder}>
      {folderName(folder)}
    </span>
  );
}

/** When it happened: relative, absolute in the tooltip. */
export function WhenCell({
  at,
  now,
}: {
  readonly at: string;
  readonly now: Date;
}): React.JSX.Element {
  const { i18n } = useTranslation();
  return (
    <time dateTime={at} title={new Date(at).toLocaleString(i18n.language)}>
      {agoFrom(at, now, i18n.language)}
    </time>
  );
}

/** How long it ran, or a dash. */
export function DurationCell({ invocation }: InvocationProps): React.JSX.Element {
  const { i18n } = useTranslation();
  const ms = invocation.outcome.durationMs;
  return (
    <span className="tabular-nums">{ms === null ? '—' : durationText(ms, i18n.language)}</span>
  );
}
