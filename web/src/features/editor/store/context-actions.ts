import { createRegistry } from '@/shared/lib/registry';
import type { RegistryEntry } from '@/shared/lib/registry';

/**
 * An action another feature puts in the editor's own menu, offered with a selection — the
 * terminal's "Run selection in terminal" (plan 12, B-19). The editor knows nothing of who it is.
 */
export interface EditorContextActionEntry extends RegistryEntry {
  /** A translation key, named in full where the entry is declared. */
  readonly labelKey: string;
  run(folder: string): void;
}

/** The actions of the editor's menu besides its own. */
export const editorContextActions =
  createRegistry<EditorContextActionEntry>('editor context actions');
