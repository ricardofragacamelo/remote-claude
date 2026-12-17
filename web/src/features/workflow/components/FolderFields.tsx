import { useFolderChoices } from '@/features/workspace';
import { FolderSelect } from '@/shared/components/FolderSelect';

export interface WorkflowFolderProps {
  /** Translated. */
  readonly label: string;
  readonly noneLabel: string;
  readonly value: string | undefined;
  onChange(folder: string | undefined): void;
  /** The label for a screen reader only — the form around it draws its own. */
  readonly labelHidden?: boolean;
}

/** One of the folders this user may open — the choices the workbench offers (plan 32, B-36). */
export function WorkflowFolder({
  label,
  noneLabel,
  value,
  onChange,
  labelHidden = false,
}: WorkflowFolderProps): React.JSX.Element {
  const choices = useFolderChoices(value);
  return (
    <FolderSelect
      label={label}
      labelHidden={labelHidden}
      noneLabel={noneLabel}
      value={value}
      choices={choices}
      onChange={onChange}
    />
  );
}

export interface FolderPathFieldsProps {
  readonly folder: string | undefined;
  readonly path: string;
  onFolder(folder: string | undefined): void;
  onPath(path: string): void;
  /** Translated: the folder, its placeholder while none is chosen, and the path inside it. */
  readonly labels: { readonly folder: string; readonly noFolder: string; readonly path: string };
}

/** A file inside one of the user's folders: the folder, then the path in it (B-32, B-33). */
export function FolderPathFields({
  folder,
  path,
  onFolder,
  onPath,
  labels,
}: FolderPathFieldsProps): React.JSX.Element {
  return (
    <>
      <WorkflowFolder
        label={labels.folder}
        noneLabel={labels.noFolder}
        value={folder}
        onChange={onFolder}
      />
      <label className="flex flex-col gap-1 text-ui-sm">
        {labels.path}
        <input
          className="rounded border border-border p-1"
          value={path}
          onChange={(event) => onPath(event.target.value)}
        />
      </label>
    </>
  );
}
