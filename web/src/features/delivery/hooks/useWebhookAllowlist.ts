import { useQuery } from '@tanstack/react-query';

import type { AppError } from '@/shared/api/errors';
import { deliveryKeys } from '../lib/delivery-keys';
import { fetchWebhookAllowlist } from '../services/delivery.service';
import type { WebhookEntry } from '../types/delivery';

/**
 * The webhooks the person may call (plan 37, B-08): no live event announces a change of the file —
 * it changes on `SIGHUP` —, so the screens that show it read it again when they open.
 */
export function useWebhookAllowlist() {
  return useQuery<readonly WebhookEntry[], AppError>({
    queryKey: deliveryKeys.webhooks(),
    queryFn: fetchWebhookAllowlist,
    refetchOnMount: 'always',
  });
}
