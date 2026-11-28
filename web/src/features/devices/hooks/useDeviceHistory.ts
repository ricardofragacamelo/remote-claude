import { usePagedQuery } from '@/shared/hooks/usePagedQuery';
import type { AppError } from '@/shared/api/errors';
import { deviceKeys } from '../lib/device-keys';
import { fetchDeviceHistory } from '../services/device.service';
import type { DeviceAnswer, DeviceFact, DeviceHistoryPage } from '../types/device';

/** A device's history, as the panel draws it. */
export interface DeviceHistory {
  readonly isLoading: boolean;
  readonly error: AppError | null;

  /** Every fact about the device, oldest first — the same on every page, so read from the first. */
  readonly facts: readonly DeviceFact[];

  /** The answers given from the device, newest first, every page read so far. */
  readonly answers: readonly DeviceAnswer[];
  readonly hasMore: boolean;
  readonly isLoadingMore: boolean;
  readonly moreError: AppError | null;
  loadMore(): void;
  reload(): void;
}

/**
 * What the trail knows about one device (plan 17, B-13, B-18): the facts, whole, and the answers
 * given from it a page at a time — "load more" keeps what is on screen when the next page fails.
 */
export function useDeviceHistory(deviceId: string): DeviceHistory {
  const paged = usePagedQuery<DeviceHistoryPage>({
    queryKey: deviceKeys.history(deviceId),
    fetchPage: (cursor) => fetchDeviceHistory(deviceId, cursor),
    nextCursor: (page) => page.nextCursor,
    refetchOnWindowFocus: false,
  });
  const pages = paged.pages ?? [];

  return {
    isLoading: paged.isLoading,
    error: paged.error,
    facts: pages[0]?.events ?? [],
    answers: pages.flatMap((page) => page.answers),
    hasMore: paged.hasMore,
    isLoadingMore: paged.isLoadingMore,
    moreError: paged.moreError,
    loadMore: paged.loadMore,
    reload: paged.reload,
  };
}
