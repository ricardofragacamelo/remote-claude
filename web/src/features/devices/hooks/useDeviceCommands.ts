import { BellRing, CheckSquare, Eye, Pencil, Search, ShieldCheck, ShieldOff } from 'lucide-react';

import { useCommands } from '@/features/commands';
import { listInFocus, openerInFocus, rowInFocus } from '../lib/device-focus';
import { pendingByExpiry } from '../lib/device-view';
import { isRevocable } from '../lib/revocation-summary';
import type { Device } from '../types/device';

/** The commands of the devices screen, in the order its help lists their shortcuts. */
export const DEVICE_SHORTCUT_COMMANDS = [
  'devices.focusSearch',
  'devices.openDetail',
  'devices.rename',
  'devices.revokeSelected',
  'devices.selectAll',
] as const;

/** What the commands read from the screen, and what they ask it for. */
export interface DeviceCommandsInput {
  /** Every device of the person — "the next pending" is the next of all of them, not of a filter. */
  readonly devices: readonly Device[];

  /** The rows on screen, in their order. */
  readonly rows: readonly Device[];
  readonly selected: ReadonlySet<string>;

  /** The device whose panel is open, if any. */
  readonly openId: string | undefined;
  focusSearch(): void;
  selectAll(): void;
  onOpen(deviceId: string): void;
  onApprove(deviceId: string): void;
  onRename(deviceId: string): void;
  onRevoke(devices: readonly Device[]): void;
  onTestPush(deviceId: string): void;
}

/** The device a command about "this one" acts on: the row in focus, else the open panel's. */
function current(input: DeviceCommandsInput): Device | undefined {
  const id = rowInFocus() ?? input.openId;
  return input.devices.find((device) => device.id === id);
}

/** What "revoke selected" revokes: the selection on screen — or, with none, the row in focus. */
function revokeTargets(input: DeviceCommandsInput): readonly Device[] {
  const selected = input.rows.filter((device) => input.selected.has(device.id));
  const inFocus = current(input);
  const targets = selected.length > 0 || inFocus === undefined ? selected : [inFocus];

  return targets.filter(isRevocable);
}

/** What "test the notification" tests: the one device selected, else the one in focus — approved. */
function testTarget(input: DeviceCommandsInput): Device | undefined {
  const selected = input.rows.filter((device) => input.selected.has(device.id));
  const target = selected.length === 1 ? selected[0] : current(input);

  return target?.status === 'approved' ? target : undefined;
}

/** The pending device that would expire first — "the next one" to approve. */
function nextPending(input: DeviceCommandsInput): Device | undefined {
  return pendingByExpiry(input.devices)[0];
}

/**
 * The shortcuts and palette commands of the devices screen (plan 17, B-23, S-108), registered while
 * it is mounted: `/` searches, `Enter` opens the row in focus, `F2` renames it, `Delete` asks to revoke
 * the selection, `Ctrl/Cmd+A` in the list selects every row; and, from the palette, approving the next
 * pending device — which opens its second step, and never approves — and testing the notification of
 * the one selected. Each one is available only when there is something for it to act on; otherwise
 * its key is left to the browser.
 */
export function useDeviceCommands(input: DeviceCommandsInput): void {
  useCommands([
    {
      id: 'devices.focusSearch',
      labelKey: 'devices.command.focusSearch',
      category: 'view',
      icon: Search,
      run: input.focusSearch,
      keys: [{ key: '/', context: 'global' }],
    },
    {
      id: 'devices.openDetail',
      labelKey: 'devices.command.openDetail',
      category: 'view',
      icon: Eye,
      when: openerInFocus,
      run: () => {
        const id = rowInFocus();
        if (id !== null) input.onOpen(id);
      },
      keys: [{ key: 'Enter', context: 'global' }],
    },
    {
      id: 'devices.rename',
      labelKey: 'devices.command.rename',
      category: 'view',
      icon: Pencil,
      when: () => current(input) !== undefined,
      run: () => {
        const device = current(input);
        if (device !== undefined) input.onRename(device.id);
      },
      keys: [{ key: 'F2', context: 'global' }],
    },
    {
      id: 'devices.revokeSelected',
      labelKey: 'devices.command.revokeSelected',
      category: 'view',
      icon: ShieldOff,
      when: () => revokeTargets(input).length > 0,
      run: () => {
        input.onRevoke(revokeTargets(input));
      },
      keys: [{ key: 'Delete', context: 'global' }],
    },
    {
      id: 'devices.selectAll',
      labelKey: 'devices.command.selectAll',
      category: 'view',
      icon: CheckSquare,
      when: listInFocus,
      run: input.selectAll,
      keys: [{ key: 'Mod+A', context: 'global' }],
    },
    {
      id: 'devices.approveNext',
      labelKey: 'devices.command.approveNext',
      category: 'view',
      icon: ShieldCheck,
      when: () => nextPending(input) !== undefined,
      run: () => {
        const device = nextPending(input);
        if (device !== undefined) input.onApprove(device.id);
      },
    },
    {
      id: 'devices.testNotification',
      labelKey: 'devices.command.testNotification',
      category: 'view',
      icon: BellRing,
      when: () => testTarget(input) !== undefined,
      run: () => {
        const device = testTarget(input);
        if (device !== undefined) input.onTestPush(device.id);
      },
    },
  ]);
}
