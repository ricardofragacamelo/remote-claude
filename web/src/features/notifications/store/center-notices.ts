import type { ComponentType } from 'react';

import { createRegistry } from '@/shared/lib/registry';
import type { RegistryEntry } from '@/shared/lib/registry';

/** What a standing notice is given: the way to close the centre when it leads somewhere else. */
export interface CenterNoticeProps {
  onLeave(): void;
}

/**
 * A notice the centre shows above its history while something stands — a device waiting for
 * approval (plan 17, B-22) —, drawn by the feature that knows it and gone when it no longer holds.
 * Not a kept notification: nothing is written to the server, and nothing needs clearing.
 */
export interface CenterNoticeEntry extends RegistryEntry {
  /** Draws its entries — or nothing, when nothing stands. */
  readonly component: ComponentType<CenterNoticeProps>;
}

/** The standing notices of the notification centre. */
export const centerNotices = createRegistry<CenterNoticeEntry>('notification centre notices');
