import { useTranslation } from 'react-i18next';
import type { WorkflowIssue, WorkflowVersion } from '@remote-claude/contracts';

import { TextDiff } from '@/features/editor';
import { DialogFrame } from '@/shared/components/DialogFrame';
import { ErrorState } from '@/shared/components/ErrorState';
import { LoadStatus } from '@/shared/components/LoadStatus';
import { Button } from '@/shared/components/ui/button';
import { useWorkflowDetail, useWorkflowVersion, useWorkflows } from '../hooks/useWorkflows';
import { sensitiveLines } from '../lib/sensitive';
import { ErrorLine } from './ErrorLine';
import type { SensitiveKind } from '../lib/sensitive';

export interface ActivationDialogProps {
  readonly workflowId: string;
  /** A version other than the latest — turning an earlier one on again (plan 36, S-94). */
  readonly version?: number;
  onClose(): void;
}

/** What each kind of highlighted line is called — named in full so the i18n check sees each key. */
const KINDS: Readonly<Record<SensitiveKind, string>> = {
  autonomy: 'workflow.activationKind.autonomy',
  allow: 'workflow.activationKind.allow',
  session: 'workflow.activationKind.session',
  notify: 'workflow.activationKind.notify',
  folder: 'workflow.activationKind.folder',
  engine: 'workflow.activationKind.engine',
};

/**
 * Turning a version on, reviewed (plan 32, B-36, D-32): without an active version, the whole text;
 * with one, the diff against it in Monaco's read-only diff — and, beside it, the lines that hand out
 * autonomy (`permissions`, each item of `allow`), sessions, notices, folders and engines (S-189). An
 * invalid version is never offered: its errors are what the dialog shows (S-190).
 */
export function ActivationDialog({
  workflowId,
  version: chosen,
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
        <ActivationBody workflowId={workflowId} activeVersion={activeVersion} reviewed={latest} />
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
}: {
  readonly workflowId: string;
  readonly activeVersion: number | null;
  /** The version under review, once there is one to show. */
  readonly reviewed: WorkflowVersion | undefined;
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
    />
  );
}

interface ReviewProps {
  readonly text: string;
  readonly previous: string | null;
  readonly errors: readonly WorkflowIssue[];
}

function Review({ text, previous, errors }: ReviewProps): React.JSX.Element {
  const { t } = useTranslation();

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

  const lines = sensitiveLines(text);
  return (
    <div className="flex flex-col gap-3">
      <section aria-label={t('workflow.activation.sensitive')}>
        <h3 className="text-ui-sm font-medium">{t('workflow.activation.sensitive')}</h3>
        {lines.length === 0 ? (
          <p className="text-ui-sm text-muted-foreground">
            {t('workflow.activation.nothingSensitive')}
          </p>
        ) : (
          <ul className="text-ui-sm">
            {lines.map((line) => (
              <li key={line.line} data-kind={line.kind}>
                <span className="font-medium">{t(KINDS[line.kind])}</span>{' '}
                <span className="text-muted-foreground">
                  {t('workflow.activation.line', { line: line.line })}
                </span>{' '}
                <code>{line.text}</code>
              </li>
            ))}
          </ul>
        )}
      </section>
      {previous === null ? (
        <pre
          aria-label={t('workflow.activation.text')}
          className="max-h-80 overflow-auto text-ui-sm"
        >
          {text}
        </pre>
      ) : (
        <div className="h-80">
          <TextDiff
            original={previous}
            modified={text}
            language="yaml"
            originalLabel={t('workflow.activation.activeSide')}
            modifiedLabel={t('workflow.activation.newSide')}
          />
        </div>
      )}
    </div>
  );
}
