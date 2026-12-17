import { useId } from 'react';
import {
  ChevronDown,
  FilePlus2,
  History,
  LayoutTemplate,
  Pause,
  Plus,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { RowMenu } from '@/shared/components/RowMenu';
import type { SelectionBarAction } from '@/shared/components/SelectionActionBar';
import { Button } from '@/shared/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { keepTakenFocus } from '@/shared/lib/menu-focus';

/** The ways a workflow starts to exist here (plan 32, D-85). */
export interface NewWorkflowActions {
  onBlank(): void;
  /** Describing it to the assistant (plan 41, D-06) — absent where there is no assistant. */
  readonly onDescribe: (() => void) | undefined;
  /** The models of the product — absent where there is no screen of them to open. */
  readonly onTemplate: (() => void) | undefined;
  onImport(): void;
}

export interface WorkflowsToolbarProps extends NewWorkflowActions {
  readonly paused: boolean;
  readonly held: number;
  onPause(): void;
  onResume(): void;
  /** Every run of every workflow — absent where there is no screen of them to open. */
  readonly onOpenRuns: (() => void) | undefined;
}

/**
 * The bar over the list (plan 32, D-85, S-269, S-270): "New workflow" with its ways — blank,
 * described to the assistant, from a model of the product, from a file or a text — and, in the `⋯`, what is about every workflow.
 * While they are paused, that is said here with the way back, never left inside a menu.
 */
export function WorkflowsToolbar({
  paused,
  held,
  onPause,
  onResume,
  onOpenRuns,
  ...create
}: WorkflowsToolbarProps): React.JSX.Element {
  const { t } = useTranslation();
  const more: SelectionBarAction[] = [
    ...(onOpenRuns === undefined
      ? []
      : [always('workflow.runs', 'workflow.list.allRuns', History, onOpenRuns)]),
    ...(paused ? [] : [always('workflow.pause', 'workflow.switch.pause', Pause, onPause)]),
  ];
  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label={t('workflow.list.bar')} className="flex items-center gap-2">
        <NewWorkflowMenu {...create} />
        {more.length > 0 && <RowMenu label={t('workflow.list.more')} actions={more} />}
      </div>
      {paused && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warning px-3 py-2 text-ui"
        >
          <span>{t('workflow.switch.paused')}</span>
          <Button size="sm" onClick={onResume}>
            {t('workflow.switch.resume', { held })}
          </Button>
        </div>
      )}
    </div>
  );
}

/** An action that can always run. */
function always(
  id: string,
  labelKey: string,
  icon: LucideIcon,
  run: () => void,
): SelectionBarAction {
  return { id, labelKey, icon, available: () => true, run };
}

/** "New workflow", each way with what it is for. */
function NewWorkflowMenu({
  onBlank,
  onDescribe,
  onTemplate,
  onImport,
}: NewWorkflowActions): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button>
          <Plus className="size-4" aria-hidden />
          {t('workflow.list.new')}
          <ChevronDown className="size-4" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-80" onCloseAutoFocus={keepTakenFocus}>
        <Way
          icon={FilePlus2}
          title={t('workflow.newMenu.blank')}
          hint={t('workflow.newMenu.blankHint')}
          onSelect={onBlank}
        />
        {onDescribe !== undefined && (
          <Way
            icon={Sparkles}
            title={t('workflow.newMenu.describe')}
            hint={t('workflow.newMenu.describeHint')}
            onSelect={onDescribe}
          />
        )}
        {onTemplate !== undefined && (
          <Way
            icon={LayoutTemplate}
            title={t('workflow.newMenu.template')}
            hint={t('workflow.newMenu.templateHint')}
            onSelect={onTemplate}
          />
        )}
        <Way
          icon={Upload}
          title={t('workflow.newMenu.import')}
          hint={t('workflow.newMenu.importHint')}
          onSelect={onImport}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** One way: its title is its name, and what it is for describes it. */
function Way({
  icon: Icon,
  title,
  hint,
  onSelect,
}: {
  readonly icon: LucideIcon;
  readonly title: string;
  readonly hint: string;
  onSelect(): void;
}): React.JSX.Element {
  const id = useId();
  return (
    <DropdownMenuItem
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-hint`}
      className="items-start py-2 md:py-2"
      onSelect={onSelect}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span className="flex flex-col">
        <span id={`${id}-title`} className="font-medium">
          {title}
        </span>
        <span id={`${id}-hint`} className="text-ui-sm text-muted-foreground">
          {hint}
        </span>
      </span>
    </DropdownMenuItem>
  );
}
