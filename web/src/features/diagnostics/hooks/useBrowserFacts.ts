import { useTranslation } from 'react-i18next';

import { wsClient } from '@/shared/api/ws';
import type { ConnectionStats, ConnectionStatus } from '@/shared/api/ws-client';
import { config } from '@/shared/config/env';
import { useConnectionStatus } from '@/shared/hooks/useConnectionStatus';

/** What this browser knows of itself and of its connection (plan 18, S-113). */
export interface BrowserFacts extends ConnectionStats {
  readonly webVersion: string;
  readonly status: ConnectionStatus;
  readonly language: string;
}

/**
 * The "This browser" panel's facts: the version of the web, what the server said it is, the
 * protocol, since when the socket is up, how many times it came back, the last replay with a hole,
 * the limits the server announced, how far its clock is from this one, and the language. Read again
 * whenever the connection changes state.
 */
export function useBrowserFacts(): BrowserFacts {
  const status = useConnectionStatus();
  const { i18n } = useTranslation();

  return {
    ...wsClient.stats(),
    webVersion: config.appVersion,
    status,
    language: i18n.language,
  };
}
