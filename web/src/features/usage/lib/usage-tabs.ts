import { Cpu, FolderTree, LayoutDashboard, MessagesSquare, PlayCircle } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ComponentType } from 'react';

import { createRegistry } from '@/shared/lib/registry';
import type { Registry, RegistryEntry } from '@/shared/lib/registry';
import type { UsageDimension } from '../types/usage';
import type { UsageView } from './usage-view';

/** What the body of a tab is given: everything the screen knows and every way to change it. */
export interface UsageTabBodyProps {
  readonly view: UsageView;
}

/**
 * One tab of the usage screen (plan 16, B-05). The overview and the four breakdowns are declared
 * here; a tab another phase brings — the budgets of F3 — registers itself with its own `Body`, and
 * the search, the tab list and the screen pick it up through the same path, with nothing else to
 * change.
 */
export interface UsageTab extends RegistryEntry {
  /** A translation key, named in full where the tab is declared. */
  readonly labelKey: string;
  readonly icon: LucideIcon;

  /** A breakdown tab: the table of this dimension. */
  readonly dimension?: UsageDimension;

  /** A tab with a body of its own. */
  readonly Body?: ComponentType<UsageTabBodyProps>;
}

/** The tab a link with no tab — or one nobody registered — opens on. */
export const DEFAULT_USAGE_TAB = 'overview';

const DECLARED: readonly UsageTab[] = [
  {
    id: DEFAULT_USAGE_TAB,
    position: 100,
    labelKey: 'usage.tab.overview',
    icon: LayoutDashboard,
  },
  {
    id: 'folders',
    position: 200,
    labelKey: 'usage.tab.folders',
    icon: FolderTree,
    dimension: 'folder',
  },
  {
    id: 'sessions',
    position: 300,
    labelKey: 'usage.tab.sessions',
    icon: PlayCircle,
    dimension: 'session',
  },
  {
    id: 'conversations',
    position: 400,
    labelKey: 'usage.tab.conversations',
    icon: MessagesSquare,
    dimension: 'conversation',
  },
  { id: 'models', position: 500, labelKey: 'usage.tab.models', icon: Cpu, dimension: 'model' },
];

/** The tabs of the usage screen, in order. */
export const usageTabs: Registry<UsageTab> = createRegistry('usage tabs', DECLARED);
