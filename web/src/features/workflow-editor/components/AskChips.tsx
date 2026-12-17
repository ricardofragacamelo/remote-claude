import { FileText, SquareDashedMousePointer, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { IconButton } from '@/shared/components/IconButton';

/** One chip: what it is, its name, and the way to take it off — by click and by keyboard. */
function Chip({
  icon: Icon,
  kind,
  name,
  removeLabel,
  onRemove,
}: {
  readonly icon: LucideIcon;
  /** What the name is — heard, the icon says it to the eye. */
  readonly kind: string;
  readonly name: string;
  readonly removeLabel: string;
  onRemove(): void;
}): React.JSX.Element {
  return (
    <li className="flex max-w-full items-center gap-1 rounded-md border bg-muted py-0.5 pr-0.5 pl-1.5 text-ui-xs">
      <Icon aria-hidden className="size-3.5 shrink-0" />
      <span className="sr-only">{kind}</span>
      <span className="truncate font-mono" title={name}>
        {name}
      </span>
      <IconButton icon={X} label={removeLabel} className="size-5" onClick={onRemove} />
    </li>
  );
}

/**
 * What goes with the next request (plan 41, B-10, B-11): the step it is about and the files it
 * mentions, each a chip over the box.
 */
export function AskChips({
  step,
  files,
  onStepOff,
  onFileOff,
}: {
  readonly step: string | null;
  readonly files: readonly string[];
  onStepOff(): void;
  onFileOff(path: string): void;
}): React.JSX.Element | null {
  const { t } = useTranslation();
  if (step === null && files.length === 0) {
    return null;
  }
  return (
    <ul aria-label={t('workflowEditor.ask.chips')} className="flex flex-wrap gap-1">
      {step !== null && (
        <Chip
          icon={SquareDashedMousePointer}
          kind={t('workflowEditor.ask.stepChip')}
          name={step}
          removeLabel={t('workflowEditor.ask.stepOff', { step })}
          onRemove={onStepOff}
        />
      )}
      {files.map((path) => (
        <Chip
          key={path}
          icon={FileText}
          kind={t('workflowEditor.ask.fileChip')}
          name={path}
          removeLabel={t('workflowEditor.ask.fileOff', { file: path })}
          onRemove={() => {
            onFileOff(path);
          }}
        />
      ))}
    </ul>
  );
}
