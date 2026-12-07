import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { DialogFrame } from '@/shared/components/DialogFrame';
import { Button } from '@/shared/components/ui/button';
import { useWorkflowExport } from '../hooks/useWorkflowImport';
import { ErrorLine } from './ErrorLine';
import { FolderPathFields } from './FolderFields';

export interface ExportToDialogProps {
  readonly workflowId: string;
  readonly name: string;
  onClose(): void;
}

/**
 * A workflow written into an allowed folder (plan 32, B-32, D-31): where nothing is, it is written;
 * where a file is, the refusal says so and offers to replace it — with the version it found, never
 * blindly.
 */
export function ExportToDialog({
  workflowId,
  name,
  onClose,
}: ExportToDialogProps): React.JSX.Element {
  const { t } = useTranslation();
  const [folder, setFolder] = useState<string | undefined>(undefined);
  const [path, setPath] = useState(`${name}.yaml`);
  const { to } = useWorkflowExport();
  const existing =
    to.error?.code === 'FILE_EXISTS' ? String(to.error.params['currentEtag'] ?? '') : null;
  const write = (ifMatch: string | null): void => {
    if (folder !== undefined) {
      to.mutate({ id: workflowId, workspace: folder, path, ifMatch }, { onSuccess: onClose });
    }
  };

  return (
    <DialogFrame
      open
      onClose={onClose}
      title={t('workflow.exportTo.title', { name })}
      description={t('workflow.exportTo.description')}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('workflow.exportTo.cancel')}
          </Button>
          {existing === null ? (
            <Button disabled={folder === undefined || to.isPending} onClick={() => write(null)}>
              {t('workflow.exportTo.confirm')}
            </Button>
          ) : (
            <Button variant="destructive" disabled={to.isPending} onClick={() => write(existing)}>
              {t('workflow.exportTo.replace')}
            </Button>
          )}
        </>
      }
    >
      <FolderPathFields
        folder={folder}
        path={path}
        onFolder={setFolder}
        onPath={setPath}
        labels={{
          folder: t('workflow.exportTo.workspace'),
          noFolder: t('workflow.exportTo.noWorkspace'),
          path: t('workflow.exportTo.path'),
        }}
      />
      {existing === null ? (
        <ErrorLine error={to.error} />
      ) : (
        <p role="alert" className="text-ui-sm">
          {t('workflow.exportTo.exists')}
        </p>
      )}
    </DialogFrame>
  );
}
