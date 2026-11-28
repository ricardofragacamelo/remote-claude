/**
 * Where the devices live in the query cache — in one place, so an approval can update the list and
 * the open device together, and nothing guesses a key (docs/architecture/web/04-state-and-data.md).
 */
export const deviceKeys = {
  all: ['devices'] as const,
  list: () => [...deviceKeys.all, 'list'] as const,
  detail: (deviceId: string) => [...deviceKeys.all, 'detail', deviceId] as const,
  history: (deviceId: string) => [...deviceKeys.all, 'history', deviceId] as const,
};
