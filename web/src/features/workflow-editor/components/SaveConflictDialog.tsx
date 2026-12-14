import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';

import { TextDiff } from '@/features/editor';
import { Button } from '@/shared/components/ui/button';
import { DialogFrame } from '@/shared/components/DialogFrame';

export interface SaveConflictDialogProps {
  /** The version saved after the one this editor read, and its text. */
  readonly current: number;
  readonly saved: string;
  readonly mine: string;
  readonly busy: boolean;
  onOverwrite(): void;
  onDiscard(): void;
  onCopy(): void;
  onClose(): void;
}

/** One way out of a dialog of saving. */
interface Way {
  readonly label: string;
  readonly primary?: boolean;
  readonly disabled?: boolean;
  onChoose(): void;
}

/** The words a dialog of saving opens with. */
interface Texts {
  readonly title: string;
  readonly description: string;
}

/** A dialog of saving: what happened, its ways out as buttons, and what it shows. */
function ChoiceDialog(props: {
  readonly texts: Texts;
  readonly ways: readonly Way[];
  onClose(): void;
  readonly children?: React.ReactNode;
}): React.JSX.Element {
  const buttons = props.ways.map((way) => (
    <Button
      key={way.label}
      variant={way.primary === true ? 'primary' : 'outline'}
      disabled={way.disabled === true}
      onClick={way.onChoose}
    >
      {way.label}
    </Button>
  ));
  return (
    <DialogFrame open onClose={props.onClose} {...props.texts} footer={buttons}>
      {props.children}
    </DialogFrame>
  );
}

/** "Copy mine to a new workflow" — the way out both dialogs offer (D-11, S-90). */
function copyWay(t: TFunction, busy: boolean, onCopy: () => void, primary: boolean): Way {
  return { label: t('workflowEditor.conflict.copy'), primary, disabled: busy, onChoose: onCopy };
}

/**
 * Another version was saved while this one was being edited (plan 36, B-18; D-11): the diff of the
 * two texts, and three ways out — save mine over it, discard mine and open the saved one, copy mine
 * to a new workflow. Nothing merges by itself.
 */
export function SaveConflictDialog(props: SaveConflictDialogProps): React.JSX.Element {
  const { t } = useTranslation();
  const texts = {
    title: t('workflowEditor.conflict.title'),
    description: t('workflowEditor.conflict.description', { version: props.current }),
  };
  return (
    <ChoiceDialog
      texts={texts}
      onClose={props.onClose}
      ways={[
        copyWay(t, props.busy, props.onCopy, false),
        {
          label: t('workflowEditor.conflict.discard'),
          disabled: props.busy,
          onChoose: props.onDiscard,
        },
        {
          label: t('workflowEditor.conflict.overwrite'),
          primary: true,
          disabled: props.busy,
          onChoose: props.onOverwrite,
        },
      ]}
    >
      <div className="h-80">
        <TextDiff
          original={props.saved}
          modified={props.mine}
          language="yaml"
          originalLabel={t('workflowEditor.conflict.theirs', { version: props.current })}
          modifiedLabel={t('workflowEditor.conflict.mine')}
        />
      </div>
    </ChoiceDialog>
  );
}

export interface GoneDialogProps {
  readonly busy: boolean;
  onCopy(): void;
  onClose(): void;
}

/** The workflow was deleted elsewhere while it was edited (S-90): the text can still be kept, as a new one. */
export function GoneDialog(props: GoneDialogProps): React.JSX.Element {
  const { t } = useTranslation();
  const close: Way = { label: t('workflowEditor.gone.close'), onChoose: props.onClose };
  return (
    <ChoiceDialog
      texts={{
        title: t('workflowEditor.gone.title'),
        description: t('workflowEditor.gone.description'),
      }}
      onClose={props.onClose}
      ways={[close, copyWay(t, props.busy, props.onCopy, true)]}
    />
  );
}
