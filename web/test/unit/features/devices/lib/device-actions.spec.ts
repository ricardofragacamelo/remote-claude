import { describe, expect, it, vi } from 'vitest';

import { deviceRowActions } from '@/features/devices/lib/device-actions';
import { aDevice, anApprovedDevice, revokedNow } from '../../../../support/devices';

/** Handlers that record what was asked. */
function handlers() {
  return {
    onOpen: vi.fn(),
    onApprove: vi.fn(),
    onRevoke: vi.fn(),
    onRename: vi.fn(),
    onTestPush: vi.fn(),
  };
}

describe('deviceRowActions — plan 17, B-20, B-21, B-23', () => {
  it('offers a pending device: open, approve, rename, refuse', () => {
    const device = aDevice();
    const asked = handlers();
    const actions = deviceRowActions(device, asked);

    expect(actions.map((action) => action.id)).toEqual([
      'devices.open',
      'devices.approve',
      'devices.rename',
      'devices.refuse',
    ]);
    for (const action of actions) {
      expect(action.available()).toBe(true);
      action.run();
    }
    expect(asked.onOpen).toHaveBeenCalledWith('dev_1');
    expect(asked.onApprove).toHaveBeenCalledWith('dev_1');
    expect(asked.onRename).toHaveBeenCalledWith('dev_1');
    expect(asked.onRevoke).toHaveBeenCalledWith([device]);
  });

  it('offers an approved device: open, rename, test, revoke', () => {
    const device = anApprovedDevice();
    const asked = handlers();
    const actions = deviceRowActions(device, asked);

    expect(actions.map((action) => action.id)).toEqual([
      'devices.open',
      'devices.rename',
      'devices.testPush',
      'devices.revoke',
    ]);
    for (const action of actions) action.run();
    expect(asked.onTestPush).toHaveBeenCalledWith('dev_1');
    expect(asked.onRevoke).toHaveBeenCalledWith([device]);
  });

  it('offers a revoked device only what does not change its state', () => {
    expect(deviceRowActions(revokedNow(aDevice()), handlers()).map((action) => action.id)).toEqual([
      'devices.open',
      'devices.rename',
    ]);
  });
});
