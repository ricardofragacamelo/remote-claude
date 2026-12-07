import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowImportPreviewPayload } from '@remote-claude/contracts';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/components/ui/tabs';
import { DialogFrame } from '@/shared/components/DialogFrame';
import { Button } from '@/shared/components/ui/button';
import { useWorkflowImport } from '../hooks/useWorkflowImport';
import type { ImportSource } from '../types/workflow';
import { ErrorLine } from './ErrorLine';
import { FolderPathFields } from './FolderFields';

export interface ImportDialogProps {
  /** The workflows of the user — the destinations a file can go to. */
  readonly workflows: readonly { readonly id: string; readonly name: string }[];
  /** Opened by "New": the paste tab (D-33). */
  readonly initial?: 'paste' | 'upload' | 'folder';
  onClose(): void;
}

type Tab = 'paste' | 'upload' | 'folder';

/** The source the person filled in, or `null` while it is incomplete. */
function sourceOf(
  tab: Tab,
  fields: { text: string; file: File | null; folder: string | undefined; path: string },
): ImportSource | null {
  if (tab === 'paste') {
    return fields.text.trim() === '' ? null : { kind: 'text', yaml: fields.text, fileName: null };
  }
  if (tab === 'upload') {
    return fields.file === null ? null : { kind: 'upload', file: fields.file };
  }
  return fields.folder === undefined || fields.path.trim() === ''
    ? null
    : { kind: 'folder', workspace: fields.folder, path: fields.path.trim() };
}

/**
 * Importing workflows (plan 32, B-36, D-33): pasted, uploaded (a `.yaml` or a `.zip`) or a file of a
 * folder; the preview — the check against this installation, the warnings, the destination by the
 * name — saves nothing; only "Import" does (S-191). A refusal says the catalogue's words and keeps
 * what was chosen (S-192). Nothing imported is ever active.
 */
export function ImportDialog({
  workflows,
  initial = 'paste',
  onClose,
}: ImportDialogProps): React.JSX.Element {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>(initial);
  const [text, setText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [folder, setFolder] = useState<string | undefined>(undefined);
  const [path, setPath] = useState('');
  const [targets, setTargets] = useState<Record<string, string>>({});
  const { preview, save } = useWorkflowImport();
  const source = sourceOf(tab, { text, file, folder, path });
  const previewed = preview.data;

  return (
    <DialogFrame
      open
      onClose={onClose}
      title={t('workflow.import.title')}
      description={t('workflow.import.description')}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('workflow.import.cancel')}
          </Button>
          <Button
            variant="outline"
            disabled={source === null || preview.isPending}
            onClick={() => {
              if (source !== null) {
                preview.mutate(source);
              }
            }}
          >
            {t('workflow.import.preview')}
          </Button>
          <Button
            disabled={source === null || previewed === undefined || save.isPending}
            onClick={() => {
              if (source !== null) {
                save.mutate({ source, targets }, { onSuccess: onClose });
              }
            }}
          >
            {t('workflow.import.confirm')}
          </Button>
        </>
      }
    >
      <Tabs value={tab} onValueChange={(value) => setTab(value as Tab)}>
        <TabsList>
          <TabsTrigger value="paste">{t('workflow.import.paste')}</TabsTrigger>
          <TabsTrigger value="upload">{t('workflow.import.upload')}</TabsTrigger>
          <TabsTrigger value="folder">{t('workflow.import.folder')}</TabsTrigger>
        </TabsList>
        <TabsContent value="paste">
          <label className="flex flex-col gap-1 text-ui-sm">
            {t('workflow.import.text')}
            <textarea
              className="min-h-40 rounded border border-border p-2 font-mono"
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
          </label>
        </TabsContent>
        <TabsContent value="upload">
          <label className="flex flex-col gap-1 text-ui-sm">
            {t('workflow.import.file')}
            <input
              type="file"
              accept=".yaml,.yml,.zip"
              onChange={(event) => setFile(event.target.files?.item(0) ?? null)}
            />
          </label>
        </TabsContent>
        <TabsContent value="folder" className="flex flex-col gap-2">
          <FolderPathFields
            folder={folder}
            path={path}
            onFolder={setFolder}
            onPath={setPath}
            labels={{
              folder: t('workflow.import.workspace'),
              noFolder: t('workflow.import.noWorkspace'),
              path: t('workflow.import.path'),
            }}
          />
        </TabsContent>
      </Tabs>
      <ErrorLine error={preview.error ?? save.error} />
      {previewed !== undefined && (
        <PreviewList
          preview={previewed}
          workflows={workflows}
          targets={targets}
          onTarget={(fileName, target) => setTargets({ ...targets, [fileName]: target })}
        />
      )}
    </DialogFrame>
  );
}

interface PreviewListProps {
  readonly preview: WorkflowImportPreviewPayload;
  readonly workflows: ImportDialogProps['workflows'];
  readonly targets: Readonly<Record<string, string>>;
  onTarget(fileName: string, target: string): void;
}

/** Each file of the import: its check, its warnings, and where it goes — the suggestion first (S-191). */
function PreviewList({
  preview,
  workflows,
  targets,
  onTarget,
}: PreviewListProps): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <ul aria-label={t('workflow.import.files')} className="flex flex-col gap-2 text-ui-sm">
      {preview.files.map((file) => (
        <li key={file.fileName} className="rounded border border-border p-2">
          <p className="font-medium">
            {t('workflow.import.fileName', { file: file.fileName, name: file.name ?? '' })}
          </p>
          <p>
            {file.check.valid
              ? t('workflow.import.valid')
              : t('workflow.import.invalid', { count: file.check.errors.length })}
            {file.check.warnings.length > 0 &&
              ` · ${t('workflow.import.warnings', { count: file.check.warnings.length })}`}
            {file.sameAsLatest && ` · ${t('workflow.import.same')}`}
          </p>
          <label className="flex items-center gap-2">
            {t('workflow.import.target')}
            <select
              value={targets[file.fileName] ?? file.suggested?.workflowId ?? 'new'}
              onChange={(event) => onTarget(file.fileName, event.target.value)}
            >
              <option value="new">{t('workflow.import.new')}</option>
              {workflows.map((workflow) => (
                <option key={workflow.id} value={workflow.id}>
                  {workflow.name}
                </option>
              ))}
            </select>
          </label>
        </li>
      ))}
    </ul>
  );
}
