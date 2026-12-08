import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type {
  WorkflowRunImportPackage,
  WorkflowRunImportRefusal,
  WorkflowRunImportResultPayload,
} from '@remote-claude/contracts';

import { DialogFrame } from '@/shared/components/DialogFrame';
import { Button } from '@/shared/components/ui/button';
import { useRunImport } from '../hooks/useRunExchange';
import { keyOf, RUN_STATUS_KEYS } from '../lib/labels';
import { ErrorLine } from './ErrorLine';

export interface RunImportDialogProps {
  onClose(): void;
  /** Opens a run of this installation — one imported now, or the one a package already is. */
  onOpenRun(runId: string): void;
}

/** The words of each refusal a package can come back with, by its code. */
const REFUSAL_KEYS: Readonly<Record<string, string>> = {
  WORKFLOW_RUN_IMPORT_REJECTED: 'workflow.error.runImportRejected',
  WORKFLOW_RUN_IMPORT_UNSUPPORTED: 'workflow.error.runImportUnsupported',
  WORKFLOW_RUN_ALREADY_IMPORTED: 'workflow.error.runAlreadyImported',
};

/** Each rule a package broke, and where — the entry or the field, never a byte of it (S-120). */
function Rules({
  details,
}: {
  readonly details: readonly { readonly field: string; readonly rule: string }[];
}): React.JSX.Element | null {
  const { t } = useTranslation();
  if (details.length === 0) {
    return null;
  }
  return (
    <ul className="list-inside list-disc">
      {details.map((detail) => (
        <li key={`${detail.rule}:${detail.field}`}>
          {t(`workflow.runImportRule.${detail.rule}`, { field: detail.field })}
        </li>
      ))}
    </ul>
  );
}

function Refused({ refusal }: { readonly refusal: WorkflowRunImportRefusal }): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <div role="alert" className="text-destructive">
      <p>{t(keyOf(REFUSAL_KEYS, refusal.code, 'workflow.runImport.refused'), refusal.params)}</p>
      <Rules details={refusal.details} />
    </div>
  );
}

/** One package, as the preview reads it (S-117…S-121). */
function PackageCard({
  pkg,
  onOpenRun,
}: {
  readonly pkg: WorkflowRunImportPackage;
  onOpenRun(runId: string): void;
}): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const run = pkg.run;
  const date = (at: string | null) =>
    at === null
      ? t('workflow.runImport.noDate')
      : new Intl.DateTimeFormat(i18n.language, { dateStyle: 'short', timeStyle: 'short' }).format(
          new Date(at),
        );
  return (
    <li className="flex flex-col gap-1 rounded border border-border p-2" aria-label={pkg.fileName}>
      <p className="font-medium">{pkg.fileName}</p>
      {pkg.refused !== null && <Refused refusal={pkg.refused} />}
      {run !== null && (
        <>
          <p>
            {t('workflow.runImport.workflow', {
              name: run.workflow.name,
              version: run.workflow.version,
            })}
          </p>
          <p>
            {t('workflow.runImport.summary', {
              status: t(keyOf(RUN_STATUS_KEYS, run.status, 'workflow.runStatus.unknown')),
              started: date(run.startedAt),
              finished: date(run.finishedAt),
            })}
          </p>
          <p>
            {t('workflow.runImport.counts', {
              steps: run.counts.steps,
              decisions: run.counts.decisions,
              errors: run.counts.errors,
              logs: run.logs,
              amount: run.cost.amount,
              unit: run.cost.unit,
              bytes: run.bytes,
            })}
          </p>
          {run.warnings.length > 0 && (
            <ul className="list-inside list-disc">
              {run.warnings.map((warning) => (
                <li key={`${warning.code}:${JSON.stringify(warning.params)}`}>
                  {t(`workflow.runImportWarning.${warning.code}`, warning.params)}
                </li>
              ))}
            </ul>
          )}
          {run.existing !== null && <Existing existing={run.existing} onOpenRun={onOpenRun} />}
        </>
      )}
    </li>
  );
}

/** A package that relates to a run of this installation (D-13): the same one, or another export. */
/** What opens a run of this installation from the dialog. */
interface OpensRun {
  onOpenRun(runId: string): void;
}

type ExistingProps = OpensRun & {
  readonly existing: NonNullable<NonNullable<WorkflowRunImportPackage['run']>['existing']>;
};

function Existing({ existing, onOpenRun }: ExistingProps): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <p role="status" className="flex flex-wrap items-center gap-2">
      {t(
        existing.relation === 'sameContent'
          ? 'workflow.runImport.alreadyHere'
          : 'workflow.runImport.sameOrigin',
      )}
      <Button variant="outline" onClick={() => onOpenRun(existing.runId)}>
        {t('workflow.runImport.openExisting')}
      </Button>
    </p>
  );
}

/** How one package ended: the run to open, or why it was refused. */
function Outcome({
  result,
  onOpenRun,
}: {
  readonly result: WorkflowRunImportResultPayload['results'][number];
  onOpenRun(runId: string): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const { created, refused } = result;
  if (created !== null) {
    return (
      <Button variant="outline" onClick={() => onOpenRun(created.runId)}>
        {t('workflow.runImport.openImported')}
      </Button>
    );
  }
  // A package is created or refused, never neither (the contract of the result).
  return <Refused refusal={refused as WorkflowRunImportRefusal} />;
}

/** What importing did, package by package — what came in opens in one click (S-121). */
type ResultsProps = OpensRun & { readonly results: WorkflowRunImportResultPayload['results'] };

function Results({ results, onOpenRun }: ResultsProps): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <ul aria-label={t('workflow.runImport.results')} className="flex flex-col gap-1">
      {results.map((result) => (
        <li key={result.fileName} className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{result.fileName}</span>
          <Outcome result={result} onOpenRun={onOpenRun} />
        </li>
      ))}
    </ul>
  );
}

/**
 * Importing runs (plan 33, B-21): a `.zip` or a `.run.yaml`, chosen or dropped; the preview — one
 * card per package, nothing written — and then the same file again (D-11). An imported run is
 * history: read-only, never in the box, never running here. A refusal says why, by its code — the
 * rule and the entry, or "written by a newer remote-claude" —; one already here offers to open it.
 */
export function RunImportDialog({ onClose, onOpenRun }: RunImportDialogProps): React.JSX.Element {
  const { t } = useTranslation();
  const [file, setFile] = useState<File | null>(null);
  const { preview, confirm, progress } = useRunImport();
  const choose = (chosen: File | null): void => {
    setFile(chosen);
    preview.reset();
    confirm.reset();
  };
  const refusal = preview.error ?? confirm.error;

  return (
    <DialogFrame
      open
      onClose={onClose}
      title={t('workflow.runImport.title')}
      description={t('workflow.runImport.description')}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('workflow.runImport.close')}
          </Button>
          <Button
            variant="outline"
            disabled={file === null || preview.isPending}
            // Disabled without a file: there is always one when it is clicked.
            onClick={() => preview.mutate(file as File)}
          >
            {t('workflow.runImport.preview')}
          </Button>
          <Button
            disabled={file === null || preview.data === undefined || confirm.isPending}
            onClick={() => confirm.mutate(file as File)}
          >
            {t('workflow.runImport.confirm')}
          </Button>
        </>
      }
    >
      <label
        className="flex flex-col gap-1 rounded border border-dashed border-border p-3 text-ui-sm"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          choose(event.dataTransfer.files[0] ?? null);
        }}
      >
        {t('workflow.runImport.file')}
        <input
          type="file"
          accept=".zip,.yaml,.yml"
          onChange={(event) => choose((event.target.files as FileList).item(0))}
        />
      </label>
      {progress !== null && (
        <progress
          aria-label={t('workflow.runImport.sending')}
          max={1}
          value={progress}
          className="w-full"
        />
      )}
      <p className="text-ui-sm text-muted-foreground">{t('workflow.runImport.about')}</p>
      <details className="text-ui-sm">
        <summary>{t('workflow.runImport.helpTitle')}</summary>
        <p>{t('workflow.runImport.helpInert')}</p>
        <p>{t('workflow.runImport.helpLoose')}</p>
        <p>{t('workflow.runImport.helpOnce')}</p>
      </details>
      {refusal !== null && (
        <div className="text-ui-sm">
          <ErrorLine error={refusal} />
          <Rules details={refusal.details} />
        </div>
      )}
      {preview.data !== undefined && confirm.data === undefined && (
        <ul
          aria-label={t('workflow.runImport.packages')}
          className="flex flex-col gap-2 text-ui-sm"
        >
          {preview.data.packages.map((pkg) => (
            <PackageCard key={pkg.fileName} pkg={pkg} onOpenRun={onOpenRun} />
          ))}
        </ul>
      )}
      {confirm.data !== undefined && (
        <Results results={confirm.data.results} onOpenRun={onOpenRun} />
      )}
    </DialogFrame>
  );
}
