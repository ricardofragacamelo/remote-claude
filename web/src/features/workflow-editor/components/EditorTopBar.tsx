import {
  ArrowLeft,
  CircleAlert,
  CircleCheck,
  Ellipsis,
  Redo2,
  Sparkles,
  Undo2,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { WorkflowDetailPayload } from '@remote-claude/contracts';

import { IconButton } from '@/shared/components/IconButton';
import { PressedChoice } from '@/shared/components/PressedChoice';
import { Button } from '@/shared/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { useIsDesktop } from '@/shared/hooks/useMediaQuery';
import { cn } from '@/shared/lib/utils';
import type { EditorMode } from '../hooks/useEditorLayout';

/** What the bar says of the text, and what it does with it. */
export interface EditorStatus {
  /** The text is not the one saved. */
  readonly dirty: boolean;
  /** How many problems the text has — 0 when it is valid. */
  readonly problems: number;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  onUndo(): void;
  onRedo(): void;
  /** Opens the problems and puts the focus in them (S-44). */
  onProblems(): void;
}

export interface EditorTopBarProps {
  readonly workflow: WorkflowDetailPayload;
  onBack(): void;
  readonly status: EditorStatus;
  readonly mode: EditorMode;
  onMode(mode: EditorMode): void;
  /** Whether the assistant's column is open, and the way to open and close it (S-47). */
  readonly assistant: boolean;
  onAssistant(): void;
  onTest(): void;
  onSave(): void;
  onSaveAndActivate(): void;
  /** Why "Save and activate" is off — translated; `null` when it is on. */
  readonly activateBlocked: string | null;
  readonly busy: boolean;
}

/** The state of activation a workflow shows in the editor. */
function activationKey(workflow: WorkflowDetailPayload): string {
  if (workflow.active === null) {
    return 'workflowEditor.top.inactive';
  }
  return workflow.active.version === workflow.latest.head.number
    ? 'workflowEditor.top.active'
    : 'workflowEditor.top.pending';
}

/** "Saved" or "Not saved", with its dot (S-43). */
function SaveState({ dirty }: { readonly dirty: boolean }): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <span className="flex items-center gap-1.5 text-ui-sm text-muted-foreground">
      <span
        aria-hidden
        className={cn('size-2 rounded-full', dirty ? 'bg-warning' : 'bg-success')}
      />
      {t(dirty ? 'workflowEditor.top.unsaved' : 'workflowEditor.top.saved')}
    </span>
  );
}

/** "Valid", or how many problems — a button that opens them (S-44). */
function Validity({ status }: { readonly status: EditorStatus }): React.JSX.Element {
  const { t } = useTranslation();
  const valid = status.problems === 0;
  const Icon = valid ? CircleCheck : CircleAlert;
  return (
    <Button
      variant="ghost"
      size="sm"
      className={cn('gap-1.5', valid ? 'text-success' : 'text-destructive')}
      onClick={status.onProblems}
    >
      <Icon aria-hidden className="size-4" />
      {valid
        ? t('workflowEditor.top.valid')
        : t('workflowEditor.top.problems', { count: status.problems })}
    </Button>
  );
}

/** Undo and redo, with their keys in the tooltip, off with nothing to do (S-45, S-46). */
function History({ status }: { readonly status: EditorStatus }): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <div className="flex items-center">
      <IconButton
        icon={Undo2}
        label={t('workflowEditor.top.undo')}
        disabled={!status.canUndo}
        onClick={status.onUndo}
      />
      <IconButton
        icon={Redo2}
        label={t('workflowEditor.top.redo')}
        disabled={!status.canRedo}
        onClick={status.onRedo}
      />
    </div>
  );
}

/** Below `md`, what does not fit: the mode and the history, in a menu (S-48). */
function MoreMenu(props: EditorTopBarProps): React.JSX.Element {
  const { t } = useTranslation();
  const other: EditorMode = props.mode === 'design' ? 'text' : 'design';
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <IconButton icon={Ellipsis} label={t('workflowEditor.top.more')} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem
          onSelect={() => {
            props.onMode(other);
          }}
        >
          {t(other === 'design' ? 'workflowEditor.top.modeDesign' : 'workflowEditor.top.modeText')}
        </DropdownMenuItem>
        <DropdownMenuItem disabled={!props.status.canUndo} onSelect={props.status.onUndo}>
          {t('workflowEditor.top.undo')}
        </DropdownMenuItem>
        <DropdownMenuItem disabled={!props.status.canRedo} onSelect={props.status.onRedo}>
          {t('workflowEditor.top.redo')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * The bar on top of the editor (plan 36, B-08; plan 39, B-10; D-04): what the text is — saved, valid
 * — without opening anything, the mode, undo and redo, the three actions and the assistant.
 */
export function EditorTopBar(props: EditorTopBarProps): React.JSX.Element {
  const { t } = useTranslation();
  const desktop = useIsDesktop();
  const { workflow, status } = props;
  return (
    <header className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b bg-sidebar px-2 py-1.5">
      <IconButton icon={ArrowLeft} label={t('workflowEditor.top.back')} onClick={props.onBack} />
      <div className="flex min-w-0 items-baseline gap-2">
        <h2 className="truncate text-ui font-ui-strong">{workflow.name}</h2>
        <span className="shrink-0 text-ui-sm text-muted-foreground">
          {t('workflowEditor.top.version', { number: workflow.latest.head.number })}
        </span>
        <span className="shrink-0 rounded border px-1.5 text-ui-xs">
          {t(activationKey(workflow))}
        </span>
      </div>
      <SaveState dirty={status.dirty} />
      <Validity status={status} />
      {desktop && (
        <>
          <PressedChoice<EditorMode>
            label={t('workflowEditor.top.mode')}
            value={props.mode}
            options={[
              ['design', t('workflowEditor.top.modeDesign')],
              ['text', t('workflowEditor.top.modeText')],
            ]}
            onChange={props.onMode}
            size="sm"
          />
          <History status={status} />
        </>
      )}
      <div className="ml-auto flex items-center gap-2">
        <Button variant="outline" size="sm" disabled={props.busy} onClick={props.onTest}>
          {t('workflowEditor.top.test')}
        </Button>
        <Button variant="outline" size="sm" disabled={props.busy} onClick={props.onSave}>
          {t('workflowEditor.top.save')}
        </Button>
        <Button
          size="sm"
          disabled={props.busy || props.activateBlocked !== null}
          title={props.activateBlocked ?? undefined}
          onClick={props.onSaveAndActivate}
        >
          {t('workflowEditor.top.saveAndActivate')}
        </Button>
        <Button
          size="sm"
          variant={props.assistant ? 'primary' : 'outline'}
          aria-pressed={props.assistant}
          className="gap-1.5"
          onClick={props.onAssistant}
        >
          <Sparkles aria-hidden className="size-4" />
          {t('workflowEditor.top.assistant')}
        </Button>
        {!desktop && <MoreMenu {...props} />}
      </div>
    </header>
  );
}
