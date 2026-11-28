import { Ban, BellRing, Eye, Pencil, ShieldCheck, ShieldOff } from 'lucide-react';

import type { SelectionBarAction } from '@/shared/components/SelectionActionBar';
import type { Device } from '../types/device';

/** What a row — its menu, its context menu — can ask the screen for. */
export interface DeviceActionHandlers {
  onOpen(deviceId: string): void;

  /** Opens the second step of the approval — never approves by itself. */
  onApprove(deviceId: string): void;

  /** Opens the confirmation of revoking (or refusing) these devices — never revokes by itself. */
  onRevoke(devices: readonly Device[]): void;
  onRename(deviceId: string): void;
  onTestPush(deviceId: string): void;
}

/**
 * What one device's row offers (plan 17, B-20, B-21, B-23): the same list for its `⋯` menu and its
 * context menu, so the two never disagree — open, approve or refuse a pending one, rename, test the
 * notification of an approved one, revoke it. Only what applies to its state is offered.
 */
export function deviceRowActions(
  device: Device,
  handlers: DeviceActionHandlers,
): readonly SelectionBarAction[] {
  const pending = device.status === 'pending';
  const approved = device.status === 'approved';
  const all: readonly (SelectionBarAction & { readonly applies: boolean })[] = [
    {
      id: 'devices.open',
      labelKey: 'devices.action.open',
      icon: Eye,
      applies: true,
      available: () => true,
      run: () => {
        handlers.onOpen(device.id);
      },
    },
    {
      id: 'devices.approve',
      labelKey: 'devices.action.approve',
      icon: ShieldCheck,
      applies: pending,
      available: () => true,
      run: () => {
        handlers.onApprove(device.id);
      },
    },
    {
      id: 'devices.rename',
      labelKey: 'devices.action.rename',
      icon: Pencil,
      applies: true,
      available: () => true,
      run: () => {
        handlers.onRename(device.id);
      },
    },
    {
      id: 'devices.testPush',
      labelKey: 'devices.action.testPush',
      icon: BellRing,
      applies: approved,
      available: () => true,
      run: () => {
        handlers.onTestPush(device.id);
      },
    },
    {
      id: 'devices.refuse',
      labelKey: 'devices.action.refuse',
      icon: Ban,
      applies: pending,
      available: () => true,
      run: () => {
        handlers.onRevoke([device]);
      },
    },
    {
      id: 'devices.revoke',
      labelKey: 'devices.action.revoke',
      icon: ShieldOff,
      applies: approved,
      available: () => true,
      run: () => {
        handlers.onRevoke([device]);
      },
    },
  ];

  return all.filter((action) => action.applies);
}
