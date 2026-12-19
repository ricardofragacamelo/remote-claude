import {
  ArrowLeft,
  Check,
  CircleAlert,
  CircleCheck,
  Ellipsis,
  History as HistoryIcon,
  Maximize2,
  Minimize2,
  Play,
  Redo2,
  Sparkles,
  Undo2,
} from 'lucide-react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import type { WorkflowDetailPayload } from '@remote-claude/contracts';

import { IconButton } from '@/shared/components/IconButton';
import { IconMenu } from '@/shared/components/IconMenu';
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
import type { HistoryState } from '../lib/edit-history';

/** What the bar says of the text, and what it does with it. */
export interface EditorStatus {
  /** The text is not the one saved. */
  readonly dirty: boolean;
  /** How many problems the text has — 0 when it is valid. */
  readonly problems: number;
  /** How many warnings it has, never ignored ones — "Valid · 2 warnings" (plan 42, S-90). */
  readonly warnings?: number;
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
  /** "Explain this workflow", in the menu of the bar (plan 41, B-15; D-12). */
  onExplain?(): void;
  /** The history of the edits, and going to one of them (plan 40, B-17). */
  readonly edits?: { readonly state: HistoryState; onGo(entry: number): void };
  /** The focus mode: on or off, and the way to change it (plan 40, B-21). */
  readonly focus?: { readonly on: boolean; onToggle(): void };
  /** "Run" (plan 42, B-15): why it is off — translated —, or `null` when it is on. */
  readonly run?: { readonly blocked: string | null; onRun(): void };
  /** "Back to vN" (plan 42, B-21): the version on before the active one, when there is one. */
  readonly previous?: { readonly version: number; onBack(): void } | null;
}

/** "Back to vN" and "Run" — the run of plan 42 at hand, each saying why when it is off. */
function RunButtons({
  run,
  previous,
  busy,
}: {
  readonly run: EditorTopBarProps['run'] | undefined;
  readonly previous: EditorTopBarProps['previous'] | undefined;
  readonly busy: boolean;
}): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <>
      {previous !== undefined && previous !== null && (
        <Button variant="outline" size="sm" className="gap-1.5" onClick={previous.onBack}>
          <Undo2 aria-hidden className="size-4" />
          {t('workflowEditor.history.back', { version: previous.version })}
        </Button>
      )}
      {run !== undefined && (
        <Button
          variant="outline"
          size="sm"
          className="gap-1.5"
          disabled={busy || run.blocked !== null}
          title={run.blocked ?? undefined}
          onClick={run.onRun}
        >
          <Play aria-hidden className="size-4" />
          {t('workflowEditor.top.run')}
        </Button>
      )}
    </>
  );
}

/** The words of each mode — named in full for the check of the catalogues. */
const MODE_KEYS: Readonly<Record<EditorMode, string>> = {
  design: 'workflowEditor.top.modeDesign',
  text: 'workflowEditor.top.modeText',
  config: 'workflowEditor.top.modeConfig',
};

const MODES: readonly EditorMode[] = ['design', 'text', 'config'];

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

/** "Valid", and how many warnings when there are some (plan 42, S-90). */
function validText(t: TFunction, warnings: number): string {
  return warnings === 0
    ? t('workflowEditor.top.valid')
    : t('workflowEditor.top.validWarnings', { count: warnings });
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
        ? validText(t, status.warnings ?? 0)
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

/**
 * The history of the edits (plan 40, B-17; D-12): each edit by its words, the newest on top, the one
 * the text is at marked; choosing one undoes or redoes up to it.
 */
function EditsMenu({
  edits,
}: {
  readonly edits: NonNullable<EditorTopBarProps['edits']>;
}): React.JSX.Element {
  const { t } = useTranslation();
  const { entries, current } = edits.state;
  return (
    <IconMenu
      icon={HistoryIcon}
      label={t('workflowEditor.top.history')}
      align="start"
      className="max-h-96 w-72 overflow-y-auto"
    >
      {entries
        .map((entry, index) => ({ entry, index }))
        .reverse()
        .map(({ entry, index }) => (
          <DropdownMenuItem
            key={`${String(index)}:${String(entry.versions[0] ?? 0)}`}
            aria-current={index === current ? 'step' : undefined}
            className={cn(index > current && 'text-muted-foreground')}
            onSelect={() => {
              edits.onGo(index);
            }}
          >
            <Check
              aria-hidden
              className={cn('size-3.5 shrink-0', index === current ? 'visible' : 'invisible')}
            />
            {t(entry.words.key, entry.words.params ?? {})}
          </DropdownMenuItem>
        ))}
    </IconMenu>
  );
}

/**
 * The menu of the bar: "Explain this workflow" (plan 41, B-15) and, below `md`, what does not fit — the
 * modes and the history (S-48).
 */
function MoreMenu(
  props: EditorTopBarProps & { readonly desktop: boolean },
): React.JSX.Element | null {
  const { t } = useTranslation();
  if (props.desktop && props.onExplain === undefined) {
    return null;
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <IconButton icon={Ellipsis} label={t('workflowEditor.top.more')} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {props.onExplain !== undefined && (
          <DropdownMenuItem onSelect={props.onExplain}>
            {t('workflowEditor.ask.explain')}
          </DropdownMenuItem>
        )}
        {!props.desktop && <NarrowItems {...props} />}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** What the bar leaves to its menu below `md`: the other modes, undo and redo. */
function NarrowItems(props: EditorTopBarProps): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <>
      {MODES.filter((mode) => mode !== props.mode).map((mode) => (
        <DropdownMenuItem
          key={mode}
          onSelect={() => {
            props.onMode(mode);
          }}
        >
          {t(MODE_KEYS[mode])}
        </DropdownMenuItem>
      ))}
      <DropdownMenuItem disabled={!props.status.canUndo} onSelect={props.status.onUndo}>
        {t('workflowEditor.top.undo')}
      </DropdownMenuItem>
      <DropdownMenuItem disabled={!props.status.canRedo} onSelect={props.status.onRedo}>
        {t('workflowEditor.top.redo')}
      </DropdownMenuItem>
    </>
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
            options={MODES.map((mode) => [mode, t(MODE_KEYS[mode])] as const)}
            onChange={props.onMode}
            size="sm"
          />
          <History status={status} />
          {props.edits !== undefined && <EditsMenu edits={props.edits} />}
        </>
      )}
      {props.focus !== undefined && (
        <IconButton
          icon={props.focus.on ? Minimize2 : Maximize2}
          label={t(props.focus.on ? 'workflowEditor.top.unfocus' : 'workflowEditor.top.focus')}
          aria-pressed={props.focus.on}
          onClick={props.focus.onToggle}
        />
      )}
      <div className="ml-auto flex items-center gap-2">
        <RunButtons run={props.run} previous={props.previous} busy={props.busy} />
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
        <MoreMenu {...props} desktop={desktop} />
      </div>
    </header>
  );
}
