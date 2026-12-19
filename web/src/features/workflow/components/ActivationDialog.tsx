import { useId } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowIssue, WorkflowVersion } from '@remote-claude/contracts';

import { TextDiff } from '@/features/editor';
import { DialogFrame } from '@/shared/components/DialogFrame';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/components/ui/tabs';
import { ErrorState } from '@/shared/components/ErrorState';
import { LoadStatus } from '@/shared/components/LoadStatus';
import { Button } from '@/shared/components/ui/button';
import { useWorkflowDetail, useWorkflowVersion, useWorkflows } from '../hooks/useWorkflows';
import { ActivationSummary } from './ActivationSummary';
import { ErrorLine } from './ErrorLine';

/** A version under review: what the review of the assistant is about (plan 41, B-13). */
export interface ReviewedVersion {
  readonly workflowId: string;
  readonly version: number;
  readonly text: string;
}

export interface ActivationDialogProps {
  readonly workflowId: string;
  /** A version other than the latest — turning an earlier one on again (plan 36, S-94). */
  readonly version?: number;
  /**
   * The review the assistant makes of a valid version, drawn by who has one to offer (plan 41, D-10,
   * D-16): never in the way of turning it on.
   */
  readonly review?: (about: ReviewedVersion) => ReactNode;
  /**
   * The drawing of the version against the active one, drawn by who has one to offer — the editor
   * (plan 42, B-20, D-13): a tab beside the diff of the text.
   */
  readonly drawing?: (pair: { readonly before: number; readonly after: number }) => ReactNode;
  onClose(): void;
}

/**
 * Turning a version on, reviewed (plan 32, B-36, D-32): without an active version, the whole text;
 * with one, the diff against it in Monaco's read-only diff — and, before it, what the version hands out:
 * autonomy (`permissions`, each item of `allow`), sessions, commands, notices, folders and engines
 * (S-189). An invalid version is never offered: its errors are what the dialog shows (S-190).
 */
export function ActivationDialog({
  workflowId,
  version: chosen,
  review,
  drawing,
  onClose,
}: ActivationDialogProps): React.JSX.Element {
  const { t } = useTranslation();
  const { detail, activeVersion, latest } = useReview(workflowId, chosen);
  const { activate } = useWorkflows();
  const confirm = confirmOf(latest, (version, contentHash) => {
    activate.mutate({ id: workflowId, version, contentHash }, { onSuccess: onClose });
  });

  return (
    <DialogFrame
      open
      wide
      onClose={onClose}
      title={t('workflow.activation.title', { name: detail.data?.name ?? '' })}
      description={t('workflow.activation.description')}
      footer={
        <ActivationFooter
          version={latest === undefined ? null : latest.head.number}
          busy={activate.isPending}
          onConfirm={confirm}
          onClose={onClose}
        />
      }
    >
      {detail.error === null ? (
        <>
          <ActivationBody
            workflowId={workflowId}
            activeVersion={activeVersion}
            reviewed={latest}
            drawing={drawing}
          />
          {latest?.check.valid === true &&
            review?.({ workflowId, version: latest.head.number, text: latest.source })}
        </>
      ) : (
        <ErrorState error={detail.error} />
      )}
      <ErrorLine error={activate.error} />
    </DialogFrame>
  );
}

/**
 * The versions under review: the latest one is handed over only once the review is on screen — the
 * active text read, when there is one — so nothing is turned on unseen.
 */
function useReview(workflowId: string, chosen: number | undefined) {
  const detail = useWorkflowDetail(workflowId);
  const activeVersion = detail.data?.active?.version ?? null;
  const active = useWorkflowVersion(workflowId, activeVersion);
  const earlier = useWorkflowVersion(workflowId, chosen ?? null);
  const reviewed = activeVersion === null || active.data !== undefined;
  const version = chosen === undefined ? detail.data?.latest : earlier.data;
  return { detail, activeVersion, latest: reviewed ? version : undefined };
}

/** What "turn on" does, or `null` when there is nothing to turn on — or nothing reviewed yet (S-190). */
function confirmOf(
  latest: WorkflowVersion | undefined,
  activate: (version: number, contentHash: string) => void,
): (() => void) | null {
  if (latest === undefined || !latest.check.valid) {
    return null;
  }
  return () => {
    activate(latest.head.number, latest.head.contentHash);
  };
}

interface ActivationFooterProps {
  readonly version: number | null;
  readonly busy: boolean;
  /** `null` — nothing to turn on: the version is invalid, or not read yet. */
  readonly onConfirm: (() => void) | null;
  onClose(): void;
}

function ActivationFooter({
  version,
  busy,
  onConfirm,
  onClose,
}: ActivationFooterProps): React.JSX.Element {
  const { t } = useTranslation();
  if (onConfirm === null) {
    return (
      <Button variant="outline" onClick={onClose}>
        {t('workflow.activation.close')}
      </Button>
    );
  }
  return (
    <>
      <Button variant="outline" onClick={onClose}>
        {t('workflow.activation.cancel')}
      </Button>
      <Button disabled={busy} onClick={onConfirm}>
        {t('workflow.activation.confirm', { version: version ?? 0 })}
      </Button>
    </>
  );
}

/** The latest version, against the active one when there is one — read before it is shown. */
function ActivationBody({
  workflowId,
  activeVersion,
  reviewed,
  drawing,
}: {
  readonly workflowId: string;
  readonly activeVersion: number | null;
  /** The version under review, once there is one to show. */
  readonly reviewed: WorkflowVersion | undefined;
  readonly drawing?: ActivationDialogProps['drawing'] | undefined;
}): React.JSX.Element {
  const { t } = useTranslation();
  const active = useWorkflowVersion(workflowId, activeVersion);
  const latest = reviewed;
  if (latest === undefined || (activeVersion !== null && active.data === undefined)) {
    return (
      <LoadStatus
        isLoading={active.error === null}
        error={active.error}
        loadingLabel={t('workflow.activation.loading')}
        onRetry={() => {
          void active.refetch();
        }}
      />
    );
  }
  return (
    <Review
      text={latest.source}
      previous={active.data?.source ?? null}
      errors={latest.check.valid ? [] : latest.check.errors}
      drawing={
        activeVersion === null
          ? null
          : (drawing?.({ before: activeVersion, after: latest.head.number }) ?? null)
      }
    />
  );
}

interface ReviewProps {
  readonly text: string;
  readonly previous: string | null;
  readonly errors: readonly WorkflowIssue[];
  /** The drawing of the change, beside the diff of the text (plan 42, B-20). */
  readonly drawing?: ReactNode;
}

/** The diff of the text, and — when the screen offers one — the drawing of the change in a tab. */
function Changes({
  text,
  previous,
  drawing,
}: {
  readonly text: string;
  readonly previous: string;
  readonly drawing: ReactNode;
}): React.JSX.Element {
  const { t } = useTranslation();
  const diff = (
    <div className="h-80">
      <TextDiff
        original={previous}
        modified={text}
        language="yaml"
        originalLabel={t('workflow.activation.activeSide')}
        modifiedLabel={t('workflow.activation.newSide')}
      />
    </div>
  );
  if (drawing === null || drawing === undefined) {
    return diff;
  }
  return (
    <Tabs defaultValue="text">
      <TabsList aria-label={t('workflow.activation.changes')}>
        <TabsTrigger value="text">{t('workflow.activation.textTab')}</TabsTrigger>
        <TabsTrigger value="drawing">{t('workflow.activation.drawingTab')}</TabsTrigger>
      </TabsList>
      <TabsContent value="text">{diff}</TabsContent>
      <TabsContent value="drawing">
        <div className="h-80">{drawing}</div>
      </TabsContent>
    </Tabs>
  );
}

function Review({ text, previous, errors, drawing }: ReviewProps): React.JSX.Element {
  const { t } = useTranslation();
  const changes = useId();

  if (errors.length > 0) {
    return (
      <section aria-label={t('workflow.activation.invalid')}>
        <p className="text-ui-sm">{t('workflow.activation.invalid')}</p>
        <ul className="list-disc pl-5 text-ui-sm">
          {errors.map((issue) => (
            <li key={`${issue.path}-${issue.messageKey}`}>
              {issue.line === null ? '' : `${t('workflow.activation.line', { line: issue.line })} `}
              {t(issue.messageKey, issue.params)}
            </li>
          ))}
        </ul>
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <ActivationSummary text={text} />
      {previous === null ? (
        <details className="rounded-md border border-border">
          <summary className="cursor-pointer px-3 py-2 text-ui-sm font-medium hover:bg-accent">
            {t('workflow.activation.fullText', { lines: text.trimEnd().split('\n').length })}
          </summary>
          <pre
            aria-label={t('workflow.activation.text')}
            className="overflow-x-auto border-t border-border p-3 text-ui-sm"
          >
            {text}
          </pre>
        </details>
      ) : (
        <section aria-labelledby={changes} className="flex flex-col gap-2">
          <h3 id={changes} className="text-ui font-semibold">
            {t('workflow.activation.changes')}
          </h3>
          <Changes text={text} previous={previous} drawing={drawing} />
        </section>
      )}
    </div>
  );
}
