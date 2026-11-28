import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';

import { commandRegistry } from '@/features/commands';
import { useDeviceCommands } from '@/features/devices/hooks/useDeviceCommands';
import type { DeviceCommandsInput } from '@/features/devices/hooks/useDeviceCommands';
import type { Device } from '@/features/devices';
import { aDevice, anApprovedDevice, revokedNow } from '../../../../support/devices';

/** What the screen hands the commands, with every request recorded. */
function input(overrides: Partial<DeviceCommandsInput> = {}): DeviceCommandsInput {
  return {
    devices: [],
    rows: [],
    selected: new Set(),
    openId: undefined,
    focusSearch: vi.fn(),
    selectAll: vi.fn(),
    onOpen: vi.fn(),
    onApprove: vi.fn(),
    onRename: vi.fn(),
    onRevoke: vi.fn(),
    onTestPush: vi.fn(),
    ...overrides,
  };
}

/** Whether the command of `id` could run now, and runs it. */
function run(id: string): boolean {
  const command = commandRegistry.command(id);
  const available = command?.when?.() ?? true;
  void command?.run();
  return available;
}

describe('useDeviceCommands — plan 17, B-23, S-108', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('acts on nothing when there is nothing to act on', () => {
    const given = input();
    renderHook(() => {
      useDeviceCommands(given);
    });

    for (const id of [
      'devices.openDetail',
      'devices.rename',
      'devices.revokeSelected',
      'devices.approveNext',
      'devices.testNotification',
      'devices.selectAll',
    ]) {
      expect(run(id)).toBe(false);
    }
    expect(given.onOpen).not.toHaveBeenCalled();
    expect(given.onRename).not.toHaveBeenCalled();
    expect(given.onApprove).not.toHaveBeenCalled();
    expect(given.onTestPush).not.toHaveBeenCalled();
    expect(given.onRevoke).toHaveBeenCalledWith([]);
    expect(given.selectAll).toHaveBeenCalled();
  });

  it('approves the pending device that expires first — one with no deadline last — never an approved one', () => {
    const noDeadline = aDevice({ id: 'none', pendingExpiresAt: null });
    const later = aDevice({ id: 'later', pendingExpiresAt: '2030-01-02T00:00:00.000Z' });
    const sooner = aDevice({ id: 'sooner', pendingExpiresAt: '2030-01-01T00:00:00.000Z' });
    const given = input({ devices: [anApprovedDevice({ id: 'ok' }), later, noDeadline, sooner] });
    renderHook(() => {
      useDeviceCommands(given);
    });

    expect(run('devices.approveNext')).toBe(true);
    expect(given.onApprove).toHaveBeenCalledWith('sooner');
  });

  it('acts on the open device when the focus is in no row', () => {
    const device = anApprovedDevice();
    const given = input({ devices: [device], rows: [device], openId: 'dev_1' });
    renderHook(() => {
      useDeviceCommands(given);
    });

    expect(run('devices.rename')).toBe(true);
    expect(given.onRename).toHaveBeenCalledWith('dev_1');
    expect(run('devices.testNotification')).toBe(true);
    expect(given.onTestPush).toHaveBeenCalledWith('dev_1');
    expect(run('devices.revokeSelected')).toBe(true);
    expect(given.onRevoke).toHaveBeenCalledWith([device]);
  });

  it('tests the one device selected, and nothing for two, or for one not approved', () => {
    const alpha = anApprovedDevice({ id: 'a' });
    const bravo = anApprovedDevice({ id: 'b' });
    const pending = aDevice({ id: 'p' });
    const rows: readonly Device[] = [alpha, bravo, pending];
    const one = input({ devices: rows, rows, selected: new Set(['b']) });
    const { unmount } = renderHook(() => {
      useDeviceCommands(one);
    });
    expect(run('devices.testNotification')).toBe(true);
    expect(one.onTestPush).toHaveBeenCalledWith('b');
    unmount();

    const two = input({ devices: rows, rows, selected: new Set(['a', 'b']) });
    const second = renderHook(() => {
      useDeviceCommands(two);
    });
    expect(run('devices.testNotification')).toBe(false);
    second.unmount();

    const notApproved = input({ devices: rows, rows, selected: new Set(['p']) });
    renderHook(() => {
      useDeviceCommands(notApproved);
    });
    expect(run('devices.testNotification')).toBe(false);
  });

  it('revokes the selection on screen, leaving out a revoked one', () => {
    const alpha = anApprovedDevice({ id: 'a' });
    const gone = revokedNow(anApprovedDevice({ id: 'g' }));
    const given = input({
      devices: [alpha, gone],
      rows: [alpha, gone],
      selected: new Set(['a', 'g']),
    });
    renderHook(() => {
      useDeviceCommands(given);
    });

    expect(run('devices.revokeSelected')).toBe(true);
    expect(given.onRevoke).toHaveBeenCalledWith([alpha]);
  });

  it('focuses the search', () => {
    const given = input();
    renderHook(() => {
      useDeviceCommands(given);
    });

    expect(run('devices.focusSearch')).toBe(true);
    expect(given.focusSearch).toHaveBeenCalled();
  });
});
