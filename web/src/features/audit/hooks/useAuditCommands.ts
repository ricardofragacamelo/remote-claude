import { ArrowDown, ArrowUp, Eraser, Link2, Search, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

import { useCommands } from '@/features/commands';

/** The commands of the trail, in the order its help lists their shortcuts (S-111). */
export const AUDIT_SHORTCUT_COMMANDS = [
  'audit.focusSearch',
  'audit.next',
  'audit.previous',
  'audit.closeDetail',
  'audit.copyLink',
  'audit.clearFilters',
  'audit.export',
] as const;

/** What the commands of the trail ask the screen for. */
export interface AuditCommandsInput {
  readonly detailOpen: boolean;
  readonly filtered: boolean;
  focusSearch(): void;
  move(step: 1 | -1): void;
  closeDetail(): void;
  copyLink(): void;
  clearFilters(): void;
}

/** A command of the trail: who it is, and what it asks the screen for. */
interface AuditCommand {
  readonly id: (typeof AUDIT_SHORTCUT_COMMANDS)[number];
  readonly labelKey: string;
  readonly icon: LucideIcon;
  readonly key?: string;
  /** Offered only while this holds; always, when absent. */
  readonly offered?: (input: AuditCommandsInput) => boolean;
  act(input: AuditCommandsInput): void;
}

/** The commands, in the order of the help — label keys as literals, for the orphan check. */
const AUDIT_COMMANDS: readonly AuditCommand[] = [
  {
    id: 'audit.focusSearch',
    labelKey: 'audit.command.focusSearch',
    icon: Search,
    key: '/',
    act: (input) => input.focusSearch(),
  },
  {
    id: 'audit.next',
    labelKey: 'audit.command.next',
    icon: ArrowDown,
    key: 'j',
    act: (input) => input.move(1),
  },
  {
    id: 'audit.previous',
    labelKey: 'audit.command.previous',
    icon: ArrowUp,
    key: 'k',
    act: (input) => input.move(-1),
  },
  {
    id: 'audit.closeDetail',
    labelKey: 'audit.command.closeDetail',
    icon: X,
    key: 'Escape',
    offered: (input) => input.detailOpen,
    act: (input) => input.closeDetail(),
  },
  {
    id: 'audit.copyLink',
    labelKey: 'audit.command.copyLink',
    icon: Link2,
    offered: (input) => input.detailOpen,
    act: (input) => input.copyLink(),
  },
  {
    id: 'audit.clearFilters',
    labelKey: 'audit.command.clearFilters',
    icon: Eraser,
    offered: (input) => input.filtered,
    act: (input) => input.clearFilters(),
  },
];

/**
 * The shortcuts of the trail, in the command palette and the editor of shortcuts of plan 06 — the
 * same actions the keyboard of the list runs (plan 14, B-25, S-111).
 */
export function useAuditCommands(input: AuditCommandsInput): void {
  useCommands(
    AUDIT_COMMANDS.map(({ id, labelKey, icon, key, offered, act }) => ({
      id,
      labelKey,
      category: 'view' as const,
      icon,
      run: () => act(input),
      ...(offered === undefined ? {} : { when: () => offered(input) }),
      ...(key === undefined ? {} : { keys: [{ key, context: 'global' as const }] }),
    })),
  );
}
