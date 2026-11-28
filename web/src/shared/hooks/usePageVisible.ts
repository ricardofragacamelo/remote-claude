import { useSyncExternalStore } from 'react';

function subscribeVisibility(changed: () => void): () => void {
  document.addEventListener('visibilitychange', changed);
  return () => {
    document.removeEventListener('visibilitychange', changed);
  };
}

function pageVisible(): boolean {
  return document.visibilityState !== 'hidden';
}

/**
 * Whether the page is on screen — a hidden browser tab is not. What a subscription that costs the
 * server something reads to let go while nobody looks, and to come back when somebody does (plan 06,
 * D-11; plan 22, S-79; plan 18, S-67).
 */
export function usePageVisible(): boolean {
  return useSyncExternalStore(subscribeVisibility, pageVisible);
}
