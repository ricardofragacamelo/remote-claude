import { useCallback, useMemo, useRef, useState } from 'react';
import { ShieldOff, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { EmptyState } from '@/shared/components/EmptyState';
import { LearnMore } from '@/shared/components/LearnMore';
import { ListStatus } from '@/shared/components/ListStatus';
import { SelectionActionBar } from '@/shared/components/SelectionActionBar';
import type { SelectionBarKeys } from '@/shared/components/SelectionActionBar';
import { Button } from '@/shared/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/shared/components/ui/sheet';
import { useClock } from '@/shared/hooks/useClock';
import { useIsDesktop } from '@/shared/hooks/useMediaQuery';
import { useDevice } from '../hooks/useDevice';
import { useDeviceCommands } from '../hooks/useDeviceCommands';
import { useDeviceList } from '../hooks/useDeviceList';
import { useDeviceSelection } from '../hooks/useDeviceSelection';
import type { DeviceSelectionProps } from '../hooks/useDeviceSelection';
import type { DeviceList } from '../hooks/useDeviceList';
import { useSearchDraft } from '@/shared/hooks/useSearchDraft';
import { useStableRows } from '../hooks/useStableRows';
import { useTestPush } from '../hooks/useTestPush';
import type { DeviceActionHandlers } from '../lib/device-actions';
import { DEFAULT_DEVICES_SEARCH } from '../lib/devices-search';
import type { DeviceFilter, DevicesSearch } from '../lib/devices-search';
import { devicesToShow } from '../lib/device-view';
import type { RevocationSummary } from '../lib/revocation-summary';
import type { Device } from '../types/device';
import { ApproveDeviceDialog } from './ApproveDeviceDialog';
import { DeviceCardList } from './DeviceCardList';
import { DeviceDetailPanel } from './DeviceDetailPanel';
import type { DevicePanelActions } from './DeviceDetailPanel';
import { DeviceFilters } from './DeviceFilters';
import { DeviceTable } from './DeviceTable';
import type { DeviceRowsProps } from './DeviceTable';
import { NewDevicesNotice } from './NewDevicesNotice';
import { RevocationResult } from './RevocationResult';
import { RevokeDevicesDialog } from './RevokeDevicesDialog';

export interface DevicesScreenProps {
  readonly search: DevicesSearch;

  /** Moves the screen to `next`. `replace` for what should not be a step of the back button. */
  onSearch(next: DevicesSearch, options?: { readonly replace?: boolean }): void;

  /** The address on screen, search included — where a fresh sign-in comes back to (S-140). */
  readonly returnTo: string;
}

const BATCH_KEYS: SelectionBarKeys = {
  ariaLabel: 'devices.batch.label',
  count: 'devices.batch.count',
};

/**
 * `/devices`, in full (plan 17, F2): the filters, the list in its four states — a table from `md`,
 * cards below —, the panel of the device in the URL, the second step of approving it, and the one
 * destructive question — revoking or refusing, one device or a selection (B-20). Everything that can
 * be a link is one: the state of the screen is its search (B-16, S-77).
 *
 * The list is filtered on the client, as the search is typed: a person has few devices (B-17). It is
 * read again every ten seconds, and keeps still while it is read: what arrives comes in at the end,
 * announced (B-22). The keys and the palette reach every action (B-23).
 */
export function DevicesScreen({
  search,
  onSearch,
  returnTo,
}: DevicesScreenProps): React.JSX.Element {
  const { i18n } = useTranslation();
  const now = useClock(false);
  const isDesktop = useIsDesktop();
  const list = useDeviceList();
  const testPush = useTestPush();
  const searchBox = useRef<HTMLDivElement>(null);
  const [asked, setAsked] = useState<readonly Device[] | null>(null);
  const [result, setResult] = useState<RevocationSummary | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const { draft, setDraft } = useSearchDraft(search.q, (q) => {
    onSearch({ ...search, q }, { replace: true });
  });

  const q = draft.trim() || undefined;
  const sorted = useMemo(
    () =>
      devicesToShow(list.devices, { status: search.status, q, sort: search.sort }, i18n.language),
    [list.devices, search.status, search.sort, q, i18n.language],
  );
  const ready = !list.isLoading && list.error === null;
  const stable = useStableRows(
    sorted,
    [search.status, search.sort, q ?? '', i18n.language].join('\n'),
    ready,
  );
  const selection = useDeviceSelection(stable.rows);

  const open = useCallback(
    (deviceId: string) => {
      onSearch({ ...search, device: deviceId, approve: undefined });
    },
    [search, onSearch],
  );

  const handlers: DeviceActionHandlers = {
    onOpen: open,
    onApprove: (deviceId) => {
      onSearch({ ...search, device: deviceId, approve: true });
    },
    onRevoke: setAsked,
    onRename: (deviceId) => {
      if (search.device !== deviceId) open(deviceId);
      setRenaming(deviceId);
    },
    onTestPush: (deviceId) => {
      testPush.send(deviceId);
      if (search.device !== deviceId) open(deviceId);
    },
  };

  useDeviceCommands({
    devices: list.devices,
    rows: stable.rows,
    selected: selection.ids,
    openId: search.device,
    focusSearch: () => {
      searchBox.current?.querySelector('input')?.focus();
    },
    selectAll: selection.selectAll,
    ...handlers,
  });

  const closePanel = (): void => {
    setRenaming(null);
    onSearch({ ...search, device: undefined, approve: undefined });
  };

  const selectedRows = selection.rows;

  const panelActions: DevicePanelActions = {
    onClose: closePanel,
    onApprove: handlers.onApprove,
    onRevoke: setAsked,
    renaming: renaming !== null && renaming === search.device,
    onRenaming: setRenaming,
    testPushOf: testPush.stateOf,
    onTestPush: testPush.send,
  };

  return (
    <div className="flex gap-4">
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <DeviceFilters
          status={search.status}
          q={draft}
          sort={search.sort}
          searchBox={searchBox}
          onStatus={(status) => {
            onSearch({ ...search, status });
          }}
          onQuery={setDraft}
          onSort={(sort) => {
            onSearch({ ...search, sort });
          }}
        />

        {result !== null && (
          <RevocationResult
            summary={result}
            onDismiss={() => {
              setResult(null);
            }}
          />
        )}

        <NewDevicesNotice count={stable.arrivals.length} onSettle={stable.settle} />

        {isDesktop && (
          <SelectionActionBar
            count={selectedRows.length}
            keys={BATCH_KEYS}
            actions={[
              {
                id: 'devices.revokeSelected',
                labelKey: 'devices.batch.revoke',
                icon: ShieldOff,
                available: () => selectedRows.length > 0,
                run: () => {
                  setAsked(selectedRows);
                },
              },
              {
                id: 'devices.clearSelection',
                labelKey: 'devices.batch.clear',
                icon: X,
                available: () => true,
                run: selection.clear,
              },
            ]}
          />
        )}

        <DeviceListBody
          list={list}
          status={search.status}
          rows={{
            devices: stable.rows,
            pushConfigured: list.pushConfigured,
            openId: search.device,
            now,
            handlers,
          }}
          selection={selection.table}
          isDesktop={isDesktop}
          onClearFilters={() => {
            setDraft('');
            onSearch({ ...DEFAULT_DEVICES_SEARCH, device: search.device });
          }}
        />
      </div>

      {search.device !== undefined && (
        <PanelFrame isDesktop={isDesktop} onClose={closePanel}>
          <DeviceDetailPanel
            key={search.device}
            deviceId={search.device}
            pushConfigured={list.pushConfigured}
            now={now}
            actions={panelActions}
          />
        </PanelFrame>
      )}

      {search.device !== undefined && search.approve === true && (
        <ApproveFromSearch
          deviceId={search.device}
          now={now}
          returnTo={returnTo}
          onClose={() => {
            onSearch({ ...search, approve: undefined }, { replace: true });
          }}
        />
      )}

      <RevokeDevicesDialog
        devices={asked}
        onClose={() => {
          setAsked(null);
        }}
        onDone={(summary) => {
          setAsked(null);
          setResult(summary);
          selection.clear();
        }}
      />
    </div>
  );
}

/** What the empty list says when the filter shows only one state: none waiting is not "no device". */
const FILTERED_EMPTY: Readonly<Partial<Record<DeviceFilter, string>>> = {
  pending: 'devices.list.noPendingDescription',
};

/**
 * The list in its four states (plan 17, B-17, S-81): the skeleton, the error with "try again", the
 * empty state that teaches — the steps to a first device (B-23) — or, when only the filters left
 * nothing, the one that offers to clear them (S-82) and, for "waiting", what to do when one comes —,
 * and the rows: a table from `md`, cards below (S-85).
 */
function DeviceListBody({
  list,
  status,
  rows,
  selection,
  isDesktop,
  onClearFilters,
}: {
  readonly list: DeviceList;
  readonly status: DeviceFilter;
  readonly rows: DeviceRowsProps;
  readonly selection: DeviceSelectionProps;
  readonly isDesktop: boolean;
  onClearFilters(): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const ready = !list.isLoading && list.error === null && list.devices.length > 0;

  return (
    <>
      <ListStatus
        isLoading={list.isLoading}
        loadingLabel={t('devices.list.loading')}
        error={list.error}
        onRetry={list.reload}
        isEmpty={list.devices.length === 0}
        emptyTitle={t('devices.list.emptyTitle')}
        emptyDescription={t('devices.list.emptyDescription')}
        emptyAction={<LearnMore section="what" topic={t('help.topic.devices')} />}
        rows={6}
      />

      {ready && rows.devices.length === 0 && (
        <EmptyState
          title={t('devices.list.filteredTitle')}
          description={t(FILTERED_EMPTY[status] ?? 'devices.list.filteredDescription')}
          action={
            <Button variant="outline" className="mt-2 self-start" onClick={onClearFilters}>
              {t('devices.list.clearFilters')}
            </Button>
          }
        />
      )}

      {ready &&
        rows.devices.length > 0 &&
        (isDesktop ? <DeviceTable {...rows} {...selection} /> : <DeviceCardList {...rows} />)}
    </>
  );
}

/** Where the panel of the open device sits: beside the list from `md`, a drawer below it. */
function PanelFrame({
  isDesktop,
  onClose,
  children,
}: {
  readonly isDesktop: boolean;
  onClose(): void;
  readonly children: React.ReactNode;
}): React.JSX.Element {
  const { t } = useTranslation();

  return isDesktop ? (
    <aside
      aria-label={t('devices.detail.label')}
      className="w-full max-w-md shrink-0 border-l border-border pl-4"
    >
      {children}
    </aside>
  ) : (
    // `open` is always true: the `device` in the URL is the open state, so all Radix ever asks
    // through `onOpenChange` is to close it.
    <Sheet open onOpenChange={onClose}>
      <SheetContent side="right">
        <SheetTitle className="sr-only">{t('devices.detail.label')}</SheetTitle>
        <SheetDescription className="sr-only">{t('devices.detail.label')}</SheetDescription>
        {children}
      </SheetContent>
    </Sheet>
  );
}

/**
 * The approval dialog the URL asks for — shown only while the device is pending: coming back from a
 * sign-in to a device approved meanwhile, or gone, opens nothing (S-140).
 */
function ApproveFromSearch({
  deviceId,
  now,
  returnTo,
  onClose,
}: {
  readonly deviceId: string;
  readonly now: number;
  readonly returnTo: string;
  onClose(): void;
}): React.JSX.Element | null {
  const { device } = useDevice(deviceId);

  return device?.status === 'pending' ? (
    <ApproveDeviceDialog device={device} now={now} returnTo={returnTo} onClose={onClose} />
  ) : null;
}
