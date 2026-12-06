import { Copy, Link2, MessagesSquare, ScrollText } from 'lucide-react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';

import type {
  AuditInvocation,
  AuditInvocationDetailPayload,
  AuditInvocationStep,
} from '@remote-claude/contracts';

import type { ConversationRef } from '@/shared/lib/conversation';

import { LearnMore } from '@/shared/components/LearnMore';
import { Button } from '@/shared/components/ui/button';
import { AUDIT_HELP } from '../lib/audit-help';
import { TraceLink } from '@/shared/components/TraceLink';
import { useCopy } from '@/shared/hooks/useCopy';
import { prettyJson } from '../lib/json-view';
import { decisionVariant, durationText, meaningOf, storyOf } from '../lib/story';
import type { StoryBeat } from '../lib/story';
import { ToolCell } from './AuditRowParts';
import { InvocationDiff } from './InvocationDiff';
import { RuleComparison } from './RuleComparison';

export interface AuditDetailProps {
  readonly detail: AuditInvocationDetailPayload;
  /** The permanent address of the invocation, as a link to copy. */
  readonly link: string;
  onOpenRule(ruleId: string): void;
  onFilterSession(sessionId: string): void;
  onFilterFolder(folder: string): void;
  /** Opens the conversation the invocation ran in, at the call (B-27). */
  onOpenConversation(target: ConversationTarget): void;
  /** Opens its live session, where the whole diff is (B-28, S-123). */
  onOpenSession(target: SessionTarget): void;
}

/** A live session of a folder — where "open its session" goes. */
export interface SessionTarget {
  readonly folder: string;
  readonly sessionId: string;
}

/** Where "open in the conversation" goes: the folder, the conversation, and the call in it. */
export interface ConversationTarget {
  readonly folder: string;
  readonly conversation: ConversationRef;
  readonly toolUseId: string | null;
}

/** A beat of the story, in words, its instant in the reader's time. */
function beatText(beat: StoryBeat, t: TFunction, locale: string): string {
  const params: Record<string, unknown> = { ...beat.params };
  if (typeof beat.params['durationMs'] === 'number') {
    params['duration'] = durationText(beat.params['durationMs'], locale);
  }
  if (beat.at !== null) {
    params['time'] = new Date(beat.at).toLocaleTimeString(locale);
  }
  return t(beat.key, params);
}

/**
 * One invocation, told (plan 14, B-21): the story in sentences, what it means for someone who does
 * not know the product, the exact input — drawn as JSON, never read field by field — and its links.
 */
export function AuditDetail({
  detail,
  link,
  onOpenRule,
  onFilterSession,
  onFilterFolder,
  onOpenConversation,
  onOpenSession,
}: AuditDetailProps): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const { invocation, steps } = detail;
  const input = prettyJson(invocation.input);
  const copyInput = useCopy(input);
  const copyLink = useCopy(link);
  const ruleId = invocation.decision.ruleId;
  const answered = steps.find((step) => step.step === 'allowed' || step.step === 'denied');

  const folder = invocation.folder;
  return (
    <div className="flex flex-col gap-4 text-ui-sm">
      <ToolCell invocation={invocation} />

      <section aria-labelledby="audit-story">
        <h2 id="audit-story" className="mb-1 font-ui text-ui-xs uppercase text-muted-foreground">
          {t('audit.detail.story')}
        </h2>
        <ol className="flex flex-col gap-1" data-audit-story>
          {storyOf(invocation, steps).map((beat) => (
            <li key={beat.key}>{beatText(beat, t, i18n.language)}</li>
          ))}
        </ol>
        {answered?.ip != null && (
          <p className="mt-1 text-ui-xs text-muted-foreground">
            {t('audit.detail.address', { ip: answered.ip })}
          </p>
        )}
      </section>

      <section aria-labelledby="audit-meaning">
        <h2 id="audit-meaning" className="mb-1 font-ui text-ui-xs uppercase text-muted-foreground">
          {t('audit.detail.meaning')}
        </h2>
        {meaningOf(invocation, steps).map((paragraph) => (
          <p key={paragraph.key} className="mb-1">
            {t(paragraph.key, { engine: invocation.origin.engine })}{' '}
            <LearnMore section={AUDIT_HELP[paragraph.section]} topic={t('audit.detail.meaning')} />
          </p>
        ))}
      </section>

      <section aria-labelledby="audit-input">
        <div className="mb-1 flex items-center justify-between">
          <h2 id="audit-input" className="font-ui text-ui-xs uppercase text-muted-foreground">
            {t('audit.detail.input')}
          </h2>
          <Button variant="outline" onClick={() => copyInput.copy()}>
            <Copy aria-hidden className="size-3.5" />
            {t(copyInput.state === 'copied' ? 'audit.detail.copied' : 'audit.action.copyInput')}
          </Button>
        </div>
        <pre
          // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a long input scrolls inside its box, and a region that scrolls must be reachable by keyboard (WCAG 2.1.1, axe scrollable-region-focusable; plan 14, S-143)
          tabIndex={0}
          aria-labelledby="audit-input"
          className="max-h-64 overflow-auto rounded bg-muted p-2 font-mono text-ui-xs focus-visible:outline-2 focus-visible:outline-ring"
          data-audit-input
        >
          {input}
        </pre>
      </section>

      <RuleSection invocation={invocation} decided={answered} />

      <InvocationDiff
        invocationId={invocation.id}
        kind={invocation.kind}
        sessionLive={detail.sessionLive === true && folder !== null}
        onOpenSession={() =>
          onOpenSession({ folder: String(folder), sessionId: invocation.sessionId })
        }
      />

      <section aria-labelledby="audit-links" className="flex flex-col gap-1">
        <h2 id="audit-links" className="font-ui text-ui-xs uppercase text-muted-foreground">
          {t('audit.detail.links')}
        </h2>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => copyLink.copy()}>
            <Link2 aria-hidden className="size-3.5" />
            {t(copyLink.state === 'copied' ? 'audit.detail.copied' : 'audit.action.copyLink')}
          </Button>
          {ruleId !== null && (
            <Button variant="outline" onClick={() => onOpenRule(ruleId)}>
              <ScrollText aria-hidden className="size-3.5" />
              {t('audit.action.openRule')}
            </Button>
          )}
          <Button variant="outline" onClick={() => onFilterSession(invocation.sessionId)}>
            {t('audit.action.filterSession')}
          </Button>
          {folder !== null && (
            <Button variant="outline" onClick={() => onFilterFolder(folder)}>
              {t('audit.action.filterFolder')}
            </Button>
          )}
        </div>
        <ConversationLink invocation={invocation} onOpen={onOpenConversation} />
        {invocation.traceId !== null && <TraceLink traceId={invocation.traceId} />}
      </section>
    </div>
  );
}

/**
 * "Open in the conversation" — or why it is not offered: an invocation recorded before the trail kept
 * its conversation and its folder has nowhere to go (S-122).
 */
function ConversationLink({
  invocation,
  onOpen,
}: {
  readonly invocation: AuditInvocation;
  onOpen(target: ConversationTarget): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const { conversation, folder } = invocation;

  if (conversation === null || folder === null) {
    return <p className="text-ui-xs text-muted-foreground">{t('audit.detail.noConversation')}</p>;
  }
  return (
    <Button
      variant="outline"
      className="self-start"
      onClick={() => onOpen({ folder, conversation, toolUseId: invocation.toolUseId })}
    >
      <MessagesSquare aria-hidden className="size-3.5" />
      {t('audit.action.openConversation')}
    </Button>
  );
}

/** The rule that answered, beside the call — when a rule answered (B-29). */
function RuleSection({
  invocation,
  decided,
}: {
  readonly invocation: AuditInvocation;
  readonly decided: AuditInvocationStep | undefined;
}): React.JSX.Element | null {
  const { t } = useTranslation();
  const byRule =
    invocation.decision.ruleId !== null || decisionVariant(invocation, decided) === 'bySessionRule';
  return byRule ? (
    <section aria-labelledby="audit-rule" className="flex flex-col gap-1">
      <h2 id="audit-rule" className="font-ui text-ui-xs uppercase text-muted-foreground">
        {t('audit.rule.title')}
      </h2>
      <RuleComparison invocation={invocation} decided={decided} />
    </section>
  ) : null;
}
