import { useQuery } from '@tanstack/react-query';

import type { AppError } from '@/shared/api/errors';
import { deliveryKeys } from '../lib/delivery-keys';
import { fetchMailStatus } from '../services/delivery.service';
import type { MailStatus } from '../types/delivery';

/** Whether this server sends mail, and the caller's address — read again each time the section opens. */
export function useMailStatus() {
  return useQuery<MailStatus, AppError>({
    queryKey: deliveryKeys.mail(),
    queryFn: fetchMailStatus,
    refetchOnMount: 'always',
  });
}
