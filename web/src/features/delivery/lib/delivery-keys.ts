/** The keys of what leaves the installation in the cache — mail and webhooks (plan 37, F4). */
export const deliveryKeys = {
  mail: () => ['mail', 'status'] as const,
  webhooks: () => ['webhooks', 'allowlist'] as const,
};
