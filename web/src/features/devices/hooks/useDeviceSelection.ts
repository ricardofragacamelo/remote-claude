import { useMemo } from 'react';

import { useSelection } from '@/shared/hooks/useSelection';
import { isRevocable } from '../lib/revocation-summary';
import type { Device } from '../types/device';

/** The selection as the table draws it — the cards have none: a batch is a desk's task. */
export interface DeviceSelectionProps {
  readonly selected: ReadonlySet<string>;
  onToggleSelected(deviceId: string, shiftKey: boolean): void;
  readonly allSelected: boolean;
  onSelectAll(): void;
}

/** The selection of the devices screen, read against the rows on screen. */
export interface DeviceSelection {
  /** The selected rows on screen, in their order — what a batch revokes. */
  readonly rows: readonly Device[];
  readonly ids: ReadonlySet<string>;
  readonly table: DeviceSelectionProps;

  /** Selects every row on screen that can still be revoked — `Ctrl/Cmd+A` (B-20). */
  selectAll(): void;
  clear(): void;
}

/**
 * The checkboxes of the devices table (plan 17, B-20, S-95): a box per row that can still be revoked,
 * Shift for the run between two of them, and "all" — every one the filters show, never more. A
 * selected device that the filters hide is not revoked by "revoke selected".
 */
export function useDeviceSelection(rows: readonly Device[]): DeviceSelection {
  const selection = useSelection();
  const revocable = useMemo(() => rows.filter(isRevocable).map((device) => device.id), [rows]);
  const allSelected = revocable.length > 0 && revocable.every((id) => selection.ids.has(id));

  const selectAll = (): void => {
    selection.selectAll(revocable);
  };

  return {
    rows: rows.filter((device) => selection.ids.has(device.id)),
    ids: selection.ids,
    table: {
      selected: selection.ids,
      onToggleSelected: (deviceId, shiftKey) => {
        selection.toggle(deviceId, { shiftKey, rowIds: revocable });
      },
      allSelected,
      onSelectAll: allSelected ? selection.clear : selectAll,
    },
    selectAll,
    clear: selection.clear,
  };
}
