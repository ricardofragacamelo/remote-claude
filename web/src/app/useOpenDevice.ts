import { useCallback } from 'react';
import { useNavigate } from '@tanstack/react-router';

/**
 * Opens a phone by id, on the devices screen, with every state listed — the trail's facts of a
 * device lead here (plan 14, B-26), whatever state the phone is in now.
 */
export function useOpenDevice(): (deviceId: string) => void {
  const navigate = useNavigate();

  return useCallback(
    (deviceId: string) => {
      void navigate({
        to: '/devices',
        search: { status: 'all', sort: 'lastSeen', device: deviceId },
      });
    },
    [navigate],
  );
}
