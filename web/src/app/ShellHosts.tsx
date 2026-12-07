import { useCallback, useEffect } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Command as CommandIcon } from 'lucide-react';

import { CommandHost, usePalette } from '@/features/commands';
import { PendingDeviceNotices, PendingDevicesStatusItem } from '@/features/devices';
import {
  BackendLevelStatusItem,
  BrowserDebugStatusItem,
  useLogsTraceLink,
} from '@/features/diagnostics';
import { NotificationBell, NotificationHost, centerNotices } from '@/features/notifications';
import { useRuleExpiryReminder } from '@/features/permission';
import {
  BUDGETS_TAB,
  BudgetStatusItem,
  DEFAULT_USAGE_SEARCH,
  useBudgetAlerts,
  useUsageRefresh,
} from '@/features/usage';
import { statusBarItems } from '@/features/workbench';
import { WorkflowStatusItem } from '@/features/workflow';
import { FolderDialogHost } from '@/features/workspace';
import { useRegistry } from '@/shared/hooks/useRegistry';
import { commandHosts } from './command-hosts';
import { manageMenu } from './global-navigation';
import { useOpenFolder } from './navigation';
import { useAppCommands } from './useAppCommands';

/**
 * The services of the shell, for somebody signed in: the commands and their shortcuts, the palette,
 * the one "Open folder" dialog, the notification centre, the once-a-day rule-expiry reminder (plan
 * 15, B-25) — and where each is reached from outside its own feature: the palette from the "manage"
 * menu, the centre from the bell of the status bar, the devices waiting for approval from the status
 * bar and the centre (plan 17, B-22), a raised log level from the status bar and every error's trace
 * to the backend's log (plan 18, B-20, B-21), the reads of the usage screen kept true by every
 * turn that ends (plan 16, B-14), and the budgets: their alerts as notifications and where they
 * stand in the status bar (plan 16, B-27).
 */
export function ShellHosts(): React.JSX.Element {
  const navigate = useNavigate();
  const openFolder = useOpenFolder();
  const welcome = useCallback(() => {
    void navigate({ to: '/' });
  }, [navigate]);
  const hosts = useRegistry(commandHosts);
  const openBudgets = useCallback(() => {
    void navigate({ to: '/usage', search: { ...DEFAULT_USAGE_SEARCH, tab: BUDGETS_TAB } });
  }, [navigate]);

  useAppCommands();
  useRuleExpiryReminder();
  useLogsTraceLink();
  useUsageRefresh();
  useBudgetAlerts(openBudgets);

  useEffect(
    () =>
      manageMenu.register({
        id: 'palette',
        position: 100,
        labelKey: 'command.palette.show',
        icon: CommandIcon,
        run: () => {
          usePalette.getState().show();
        },
      }),
    [],
  );

  useEffect(
    () =>
      statusBarItems.register({
        id: 'notifications',
        side: 'right',
        position: 400,
        component: NotificationBell,
      }),
    [],
  );

  // The devices waiting for approval, wherever the person is: in the status bar and in the centre
  // (plan 17, B-22) — the navigation's badge is declared with its entry.
  useEffect(
    () =>
      statusBarItems.register({
        id: 'devices.pending',
        side: 'right',
        position: 350,
        component: PendingDevicesStatusItem,
      }),
    [],
  );

  // Today's spend and the budget closest to its limit, in the workbench's status bar (plan 16, B-27).
  useEffect(
    () =>
      statusBarItems.register({
        id: 'usage.budgets',
        side: 'right',
        position: 320,
        component: BudgetStatusItem,
      }),
    [],
  );

  // A workflow running, wherever the person is (plan 32, B-39, S-207).
  useEffect(
    () =>
      statusBarItems.register({
        id: 'workflow.running',
        side: 'left',
        position: 400,
        component: WorkflowStatusItem,
      }),
    [],
  );

  // A level above what the installation was born with, wherever the person is (plan 18, B-21): the
  // backend's for an operator — it has no deadline (D-06) —, and this browser's for anybody (D-12).
  useEffect(() => {
    const undo = [
      statusBarItems.register({
        id: 'diagnostics.backendLevel',
        side: 'right',
        position: 330,
        component: BackendLevelStatusItem,
      }),
      statusBarItems.register({
        id: 'diagnostics.browserDebug',
        side: 'right',
        position: 340,
        component: BrowserDebugStatusItem,
      }),
    ];

    return () => {
      for (const each of undo) each();
    };
  }, []);

  useEffect(
    () =>
      centerNotices.register({
        id: 'devices.pending',
        position: 100,
        component: PendingDeviceNotices,
      }),
    [],
  );

  return (
    <>
      <CommandHost />
      <FolderDialogHost open={openFolder} welcome={welcome} />
      <NotificationHost />
      {hosts.map((host) => (
        <host.component key={host.id} />
      ))}
    </>
  );
}
