import { useCommands } from '@/features/commands';
import type { CommandDeclaration } from '@/features/commands';
import type { EditorMode } from './useEditorLayout';

/** What the commands of the editor act on (plan 40, B-18; D-16). */
export interface WorkflowEditorCommandsInput {
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  /** How many problems have a certain correction. */
  readonly fixable: number;
  readonly mode: EditorMode;
  readonly focus: boolean;
  save(): void;
  saveAndActivate(): void;
  test(): void;
  /** "Run" (plan 42, B-15) — only when the run is not refused. */
  run?(): void;
  readonly canRun?: boolean;
  setMode(mode: EditorMode): void;
  undo(): void;
  redo(): void;
  fixAll(): void;
  assistant(): void;
  toggleFocus(): void;
  turnDrawing(): void;
  exportImage(format: 'svg' | 'png'): void;
}

/** The words of each command — named in full for the check of the catalogues. */
const LABELS = {
  save: 'workflowEditor.command.save',
  saveAndActivate: 'workflowEditor.command.saveAndActivate',
  test: 'workflowEditor.command.test',
  run: 'workflowEditor.command.run',
  modeDesign: 'workflowEditor.command.modeDesign',
  modeText: 'workflowEditor.command.modeText',
  modeConfig: 'workflowEditor.command.modeConfig',
  undo: 'workflowEditor.command.undo',
  redo: 'workflowEditor.command.redo',
  fixAll: 'workflowEditor.command.fixAll',
  assistant: 'workflowEditor.command.assistant',
  focus: 'workflowEditor.command.focus',
  turnDrawing: 'workflowEditor.command.turnDrawing',
  exportSvg: 'workflowEditor.command.exportSvg',
  exportPng: 'workflowEditor.command.exportPng',
} as const;

/** A command of the editor with no shortcut of its own — the palette runs it. */
function command(
  id: keyof typeof LABELS,
  category: CommandDeclaration['category'],
  run: () => void,
  when?: () => boolean,
): CommandDeclaration {
  return {
    id: `workflowEditor.${id}`,
    labelKey: LABELS[id],
    category,
    run,
    ...(when === undefined ? {} : { when }),
  };
}

/**
 * The actions of the workflow editor in the palette of the app (plan 40, B-18; D-16), registered while
 * the editor is open and gone when it closes; the focus mode also by F11 with the focus in the canvas.
 */
export function useWorkflowEditorCommands(input: WorkflowEditorCommandsInput): void {
  useCommands([
    command('save', 'file', input.save),
    command('saveAndActivate', 'file', input.saveAndActivate),
    command('test', 'view', input.test),
    command(
      'run',
      'view',
      () => {
        input.run?.();
      },
      () => input.canRun === true,
    ),
    command(
      'modeDesign',
      'view',
      () => {
        input.setMode('design');
      },
      () => input.mode !== 'design',
    ),
    command(
      'modeText',
      'view',
      () => {
        input.setMode('text');
      },
      () => input.mode !== 'text',
    ),
    command(
      'modeConfig',
      'view',
      () => {
        input.setMode('config');
      },
      () => input.mode !== 'config',
    ),
    command('undo', 'file', input.undo, () => input.canUndo),
    command('redo', 'file', input.redo, () => input.canRedo),
    command('fixAll', 'file', input.fixAll, () => input.fixable > 0),
    command('assistant', 'view', input.assistant),
    {
      ...command('focus', 'view', input.toggleFocus),
      keys: [{ key: 'F11', context: 'workflowEditor' }],
    },
    command('turnDrawing', 'view', input.turnDrawing),
    command('exportSvg', 'file', () => {
      input.exportImage('svg');
    }),
    command('exportPng', 'file', () => {
      input.exportImage('png');
    }),
  ]);
}
