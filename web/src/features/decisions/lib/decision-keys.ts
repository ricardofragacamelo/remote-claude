/** The cache keys of the box: one list, the recent pages, and each decision. */
export const decisionKeys = {
  all: ['decisions'] as const,
  open: () => [...decisionKeys.all, 'open'] as const,
  recent: () => [...decisionKeys.all, 'recent'] as const,
  one: (id: string) => [...decisionKeys.all, 'one', id] as const,
};
