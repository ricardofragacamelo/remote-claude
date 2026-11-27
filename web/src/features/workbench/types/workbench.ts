import type { ComponentType } from 'react';
import type { LucideIcon } from 'lucide-react';

import type { RegistryEntry } from '@/shared/lib/registry';

/** Whether a folder tab can still be used, as the server revalidated it. */
export type FolderTabState = 'available' | 'notAllowed' | 'missing';

/** One folder tab — a whole workbench of one folder. */
export interface FolderTab {
  /** The real path, as the server keeps it. */
  readonly path: string;

  /** The last segment of the path — what a person calls the folder. */
  readonly name: string;

  /** The label of the root it lives under, or `null` once it lives under none. */
  readonly rootLabel: string | null;
  readonly state: FolderTabState;

  /**
   * Whether the server keeps it among the tabs. A folder the address opened is on screen before the
   * server has it — and stays unkept when the server refused it, past the ceiling of tabs.
   */
  readonly kept: boolean;
}

/** The views under `md`: one at a time, all inside the same folder tab (06 · D-08). */
export const MOBILE_VIEWS = ['explorer', 'editor', 'agent', 'panel'] as const;

export type MobileView = (typeof MOBILE_VIEWS)[number];

/** What a component placed in the workbench of one folder is given. */
export interface FolderViewProps {
  /** The real path of the folder of the tab. */
  readonly folder: string;
}

/**
 * A view of the activity bar — Explorer, Search, the agent's sessions.
 *
 * Plan 06 holds the places with placeholders; the plan that fills one registers the same id with
 * its component (plans 07, 11 and 08).
 */
export interface ViewEntry extends RegistryEntry {
  /** A translation key, named in full where the entry is declared. */
  readonly labelKey: string;
  readonly icon: LucideIcon;

  /** Absent while the place is only held: the side bar then says what will live there. */
  readonly component?: ComponentType<FolderViewProps>;

  /** The key of what the side bar says while there is no component — named in full. */
  readonly placeholderKey: string;

  /** What the view counts for the folder — the agent's questions waiting (plan 08, B-42). */
  readonly badge?: ComponentType<FolderViewProps>;
}

/**
 * Something said on a folder tab itself — a question of the agent waiting in a tab not on screen
 * (plan 08, B-42). Rendered beside the folder's name; nothing at all when there is nothing to say.
 */
export interface FolderTabBadgeEntry extends RegistryEntry {
  readonly component: ComponentType<FolderViewProps>;
}

/** A tab of the bottom panel — plans 08 and 12 register theirs. */
export interface PanelTabEntry extends RegistryEntry {
  readonly labelKey: string;
  readonly component: ComponentType<FolderViewProps>;
}

/** What an item of the status bar is shown with. */
export interface StatusItemProps {
  /** The tab on screen. */
  readonly tab: FolderTab;
}

/**
 * An item of the status bar: the folder's at the left, the app's at the right. The shell draws its
 * own (the folder, the connection, the language, the theme); anybody else registers theirs.
 */
export interface StatusItemEntry extends RegistryEntry {
  readonly side: 'left' | 'right';
  readonly component: ComponentType<StatusItemProps>;
}

/**
 * What fills the editor area of a folder tab — the editor of plan 07. The first one registered is
 * on screen; with none, the area says what will live there.
 */
export interface EditorAreaEntry extends RegistryEntry {
  readonly component: ComponentType<FolderViewProps>;
}

/**
 * Something a feature keeps per folder tab that closing the tab would lose — the editor's buffers
 * (plan 07, B-40). The workbench asks before it closes and lists the answer in the question; it
 * never learns what the feature is. Letting go of the memory is `TabRestorer.forget`.
 */
export interface FolderTabKeeper extends RegistryEntry {
  /** What closing the folder's tab would lose: its files with unsaved changes, relative to it. */
  unsaved(folder: string): readonly string[];

  /**
   * Something else closing the tab does, said in the question — the terminals of the folder, which
   * end once their grace period is over (plan 12, S-141). Translated by the dialog; `null` when there
   * is nothing to say.
   */
  notice?(folder: string): FolderTabNotice | null;
}

/** A sentence of the question to close a folder tab, as a key and its values. */
export interface FolderTabNotice {
  readonly messageKey: string;
  readonly params: Readonly<Record<string, string | number>>;
}
