import { useState } from 'react';
import {
  CircleCheck,
  CircleSlash,
  CircleX,
  ExternalLink,
  LoaderCircle,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Link } from '@tanstack/react-router';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';

import { AnsweredQuestions, PermissionOutcomeLine } from '@/features/permission';
import type { PermissionOutcome } from '@/features/permission';
import { DialogFrame } from '@/shared/components/DialogFrame';
import { Button } from '@/shared/components/ui/button';
import type { ConversationRef } from '@/shared/lib/conversation';
import { changesFileText, commandOf } from '@/shared/lib/tool-call';
import { toolLine } from '@/shared/lib/tool-label';
import type { ToolLine as ToolLineText } from '@/shared/lib/tool-label';
import { useToolResult } from '../../hooks/useToolResult';
import type { ToolResult } from '../../hooks/useToolResult';
import type { ToolAttachment, ToolExecution, ToolStatus } from '../../types/live-session';
import { ImageMarker } from './ImageMarker';
import { ScrollingPre } from './ScrollingPre';
import { SubagentChildren } from './SubagentChildren';
import { hasToolResult, ToolOutputView } from './ToolOutputView';
import type { TimelineContext } from './timeline-context';
import { ToolDiffView } from './ToolDiffView';
import { questionOf } from './question-of';
import type { QuestionView } from './question-of';

/** The icon of each state of a tool — beside its words, never instead of them (S-75). */
const STATUS_ICON: Readonly<Record<ToolStatus, LucideIcon>> = {
  running: LoaderCircle,
  succeeded: CircleCheck,
  failed: CircleX,
  denied: CircleSlash,
};

/** How long a tool has run, while it runs and the engine said — `null` otherwise. */
function runningFor(tool: ToolExecution): string | null {
  return tool.status === 'running' ? tool.elapsed : null;
}

/**
 * The accessible name of the line: what it says, its state — and, under a title, the line it would
 * have without it, so the command is still read whole (plan 08, S-74; plan 22, B-29).
 */
function accessibleName(line: ToolLineText, status: string, t: TFunction): string {
  return line.detail === null
    ? t('sessions.toolRow.label', { tool: line.text, status })
    : t('sessions.toolRow.labelTitled', { tool: line.text, detail: line.detail, status });
}

export interface ToolRowProps {
  readonly tool: ToolExecution;
  readonly context: TimelineContext;
}

/**
 * One tool, as **one line** — "Read src/x.ts", "Shell: pnpm test" — with its state by icon and by
 * word, the way the editor's extension shows it (plan 08, B-17). The line is the label the server
 * built, translated (plan 28, B-18); it may cut what does not fit, but the whole command is in its
 * accessible name, and unfolding it shows the **exact** input, never truncated (S-74). A subagent's
 * tool unfolds into what the subagent said (B-21).
 *
 * A permission is never drawn like this: while it asks, the card stands in the place of this line,
 * whole (S-76, plan 09, B-23); once settled, the line comes back with the decision in words under it.
 */
export function ToolRow({ tool, context }: ToolRowProps): React.JSX.Element {
  const { t } = useTranslation();
  const outcome = context.inline?.requests.settledByTool.get(tool.toolUseId);
  // A question of the agent is its questions and what was answered, open, in the place of the
  // generic input and output — and its decision is the answers, not "allowed by you" (plan 24,
  // B-15).
  const question = questionOf(tool, outcome);
  const decision = decisionLineOf(question, outcome);
  // Open by default once it is a question — which, read from the history, it becomes only when its
  // end arrives — until the person folds or unfolds it.
  const [toggled, setToggled] = useState<boolean | null>(null);
  const open = toggled ?? question !== null;
  const { text, name, status } = lineOf(tool, question, t);
  // Here, and not in the details: the answer lives as long as the row, so folding it and unfolding
  // it again asks for nothing (S-113).
  const result = useToolResult(
    context.reference,
    tool.toolUseId,
    open && question === null && hasToolResult(tool),
  );

  return (
    // The id marks the row for "open in the conversation", from the trail (plan 14, B-27).
    <li className="flex flex-col gap-1" data-tool-use-id={tool.toolUseId}>
      <ToolLine
        tool={tool}
        text={text}
        name={name}
        state={runningFor(tool) ?? status}
        open={open}
        onToggle={() => {
          setToggled(!open);
        }}
      />
      {decision !== undefined && <PermissionOutcomeLine outcome={decision} />}
      <DiffOf tool={tool} context={context} />
      {open && <ToolBody tool={tool} context={context} result={result} question={question} />}
    </li>
  );
}

/**
 * The decision in words, under the line — a question says it with its answers instead, and says who
 * answered it when a workflow did (plan 35, S-105).
 */
function decisionLineOf(
  question: QuestionView | null,
  outcome: PermissionOutcome | undefined,
): PermissionOutcome | undefined {
  return question === null || outcome?.via === 'workflow' ? outcome : undefined;
}

/**
 * The diff of a call that changed a file and succeeded, under its line (plan 08, B-27) — by the files
 * it changes, never by the name of the tool (plan 28, B-18).
 */
function DiffOf({ tool, context }: ToolRowProps): React.JSX.Element | null {
  return changesFileText(tool.changes) &&
    tool.status === 'succeeded' &&
    context.sessionId !== null ? (
    <ToolDiffView
      toolUseId={tool.toolUseId}
      sessionId={context.sessionId}
      folder={context.folder}
    />
  ) : null;
}

/** What the line says, its state, and its accessible name. */
function lineOf(
  tool: ToolExecution,
  question: QuestionView | null,
  t: TFunction,
): { readonly text: string; readonly name: string; readonly status: string } {
  const line = toolLine(tool, t);
  const status = stateOf(tool, question, t);

  return { text: line.text, status, name: accessibleName(line, status, t) };
}

/** The row opened: the questions answered, or the input and what the tool said. */
function ToolBody({
  tool,
  context,
  result,
  question,
}: ToolRowProps & {
  readonly result: ToolResult;
  readonly question: QuestionView | null;
}): React.JSX.Element {
  return question === null ? (
    <ToolDetails tool={tool} context={context} result={result} />
  ) : (
    <div className="ml-5 border-l border-border pl-2">
      <AnsweredQuestions {...question} />
    </div>
  );
}

/**
 * The state of the line in words. A question still open says it waits for an answer — "running" is
 * not what a question does.
 */
function stateOf(tool: ToolExecution, question: QuestionView | null, t: TFunction): string {
  return tool.kind === 'question' && tool.status === 'running' && question === null
    ? t('permission.question.pending')
    : t(`session.toolStatus.${tool.status}`);
}

/** The line itself: the fold, the state by icon, what the tool is, and the state by word. */
function ToolLine({
  tool,
  text,
  name,
  state,
  open,
  onToggle,
}: {
  readonly tool: ToolExecution;
  readonly text: string;
  readonly name: string;
  readonly state: string;
  readonly open: boolean;
  onToggle(): void;
}): React.JSX.Element {
  const Icon = STATUS_ICON[tool.status];
  const Chevron = open ? ChevronDown : ChevronRight;

  return (
    <button
      type="button"
      aria-expanded={open}
      aria-label={name}
      onClick={onToggle}
      className="flex min-w-0 items-center gap-1.5 rounded px-1 py-0.5 text-left text-ui-sm hover:bg-accent"
    >
      <Chevron className="size-3.5 shrink-0" aria-hidden />
      <Icon
        className={
          tool.status === 'running' ? 'size-3.5 shrink-0 animate-spin' : 'size-3.5 shrink-0'
        }
        aria-hidden
      />
      <span className="truncate font-code">{text}</span>
      <span className="ml-auto shrink-0 text-ui-xs text-muted-foreground">{state}</span>
    </button>
  );
}

/** One side of a shell call — what went in, what came out — under its tag, as the agent does. */
function Side({
  tag,
  label,
  children,
}: {
  readonly tag: string;
  readonly label: string;
  readonly children: React.ReactNode;
}): React.JSX.Element {
  return (
    <section aria-label={label} className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-2">
      <span aria-hidden className="pt-2 font-code text-ui-xs text-muted-foreground">
        {tag}
      </span>
      <div className="flex min-w-0 flex-col gap-1">{children}</div>
    </section>
  );
}

/**
 * The exact input of a call, whole, as JSON — the one view of it, whatever its kind: a kind this
 * build does not know is drawn here too, never an error (plan 28, S-56).
 */
function ExactInput({ tool }: { readonly tool: ToolExecution }): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <ScrollingPre label={t('sessions.toolRow.input')}>
      {JSON.stringify(tool.rawInput, null, 2)}
    </ScrollingPre>
  );
}

/** A URI this build will open on its own word, never a page it only pretends to be safe (plan 27,
 * F6 · B-22): `javascript:` and `data:` stay text, whatever a link attachment's own title claims. */
const SAFE_SCHEMES = ['http://', 'https://', 'mailto:'];

function isSafeUri(uri: string): boolean {
  return SAFE_SCHEMES.some((scheme) => uri.toLowerCase().startsWith(scheme));
}

/**
 * A `link` attachment: plain text when there is nothing safe to open, or when there is no `uri` at
 * all — a title alone names something, it does not open it. A safe one asks before it leaves the
 * product, the same confirmation the markdown reader's own external link shows.
 */
export function LinkAttachment({
  attachment,
}: {
  readonly attachment: Extract<ToolAttachment, { kind: 'link' }>;
}): React.JSX.Element {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const label = attachment.title ?? attachment.uri ?? t('sessions.toolRow.attachmentLink');

  if (attachment.uri === undefined || !isSafeUri(attachment.uri)) {
    return <p className="text-ui-sm text-muted-foreground">{label}</p>;
  }

  const uri = attachment.uri;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
        }}
        className="flex items-center gap-1.5 self-start text-ui-sm underline underline-offset-4"
      >
        <ExternalLink className="size-3.5 shrink-0" aria-hidden />
        {label}
      </button>
      <DialogFrame
        open={open}
        onClose={() => {
          setOpen(false);
        }}
        title={t('sessions.toolRow.linkConfirmTitle')}
        description={uri}
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => {
                setOpen(false);
              }}
            >
              {t('sessions.toolRow.linkConfirmCancel')}
            </Button>
            <Button
              onClick={() => {
                window.open(uri, '_blank', 'noopener,noreferrer');
                setOpen(false);
              }}
            >
              {t('sessions.toolRow.linkConfirmOpen')}
            </Button>
          </>
        }
      >
        <p className="break-all text-ui-sm">{uri}</p>
      </DialogFrame>
    </>
  );
}

/** An attachment of a kind this build does not know (B-20's own survival rule, reused here). */
export function UnknownAttachment({
  attachment,
}: {
  readonly attachment: Extract<ToolAttachment, { kind: 'unknown' }>;
}): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <p className="text-ui-xs text-muted-foreground">
      {t('sessions.message.unknownBlock', { blockType: attachment.type ?? '' })}
    </p>
  );
}

/** One attachment, drawn by its own `kind` — never by guessing at a URI's scheme beforehand. */
export function Attachment({
  attachment,
  conversation,
}: {
  readonly attachment: ToolAttachment;
  readonly conversation: ConversationRef | null;
}): React.JSX.Element {
  switch (attachment.kind) {
    case 'image':
      return (
        <ImageMarker
          block={{
            kind: 'image',
            text: '',
            ...(attachment.blockId === undefined ? {} : { blockId: attachment.blockId }),
            ...(attachment.mediaType === undefined ? {} : { mediaType: attachment.mediaType }),
            ...(attachment.size === undefined ? {} : { size: attachment.size }),
          }}
          conversation={conversation}
        />
      );
    case 'link':
      return <LinkAttachment attachment={attachment} />;
    case 'unknown':
      return <UnknownAttachment attachment={attachment} />;
  }
}

/** The media and the links a tool's result carried besides its text (plan 27, F6 · B-22). */
export function AttachmentsView({
  attachments,
  conversation,
}: {
  readonly attachments: readonly ToolAttachment[];
  readonly conversation: ConversationRef | null;
}): React.JSX.Element {
  return (
    <div className="flex flex-col gap-2">
      {attachments.map((attachment, index) => (
        <Attachment key={index} attachment={attachment} conversation={conversation} />
      ))}
    </div>
  );
}

/** The exact input, how it ended, what it said, the way to the trail — and a subagent's own words. */
function ToolDetails({
  tool,
  context,
  result,
}: ToolRowProps & { readonly result: ToolResult }): React.JSX.Element {
  const { t } = useTranslation();
  // A call with a command line is drawn as it went in and what came out (plan 22, B-29).
  const command = commandOf(tool.subject);
  const said =
    tool.status === 'denied' ? (
      <p className="text-ui-xs text-destructive">
        {t('sessions.toolRow.denied', { reason: tool.summary ?? '' })}
      </p>
    ) : (
      <ToolOutputView summary={tool.summary} result={result} />
    );

  return (
    <div className="ml-5 flex flex-col gap-2 border-l border-border pl-2">
      {command === null ? (
        <>
          <ExactInput tool={tool} />
          {said}
        </>
      ) : (
        <>
          <Side tag={t('sessions.toolRow.in')} label={t('sessions.toolRow.input')}>
            <ScrollingPre>{command}</ScrollingPre>
          </Side>
          {tool.status !== 'running' && (
            <Side tag={t('sessions.toolRow.out')} label={t('sessions.toolRow.output')}>
              {said}
            </Side>
          )}
        </>
      )}
      {tool.attachments !== undefined && tool.attachments.length > 0 && (
        <AttachmentsView attachments={tool.attachments} conversation={context.reference} />
      )}
      {tool.kind === 'agent' && <SubagentChildren tool={tool} context={context} />}
      {context.sessionId !== null && (
        <Link
          // The invocation itself, by the pair the card knows (plan 14, B-33, S-137).
          to="/audit/calls/$sessionId/$toolUseId"
          params={{ sessionId: context.sessionId, toolUseId: tool.toolUseId }}
          className="self-start text-ui-xs underline underline-offset-4"
        >
          {t('sessions.toolRow.trail')}
        </Link>
      )}
    </div>
  );
}
