import type { ComponentType } from 'react';
import type { TFunction } from 'i18next';

import { createRegistry } from '@/shared/lib/registry';
import type { Registry, RegistryEntry } from '@/shared/lib/registry';
import type { HelpExtra } from '@/shared/components/HelpPanel';

/** What a panel of an engine is given by the screen. */
export interface UsagePanelProps {
  /** The zone the user's days are cut in — what an absolute time is written in. */
  readonly timeZone: string;
}

/**
 * Something only one engine has on the usage screen (plan 16, B-15, B-21, B-22): a `notice` under the
 * cards — the subscription account of S-70 —, a `panel` of its own on the overview — the limits of
 * the account of S-80 —, and its parts of the help. The screen reads this registry and never imports
 * `engines/` (ADR-025); the extension registers itself from `web/src/app/engines/`. Nothing
 * registered, nothing shown.
 */
export interface UsagePanel extends RegistryEntry {
  readonly engine: string;
  readonly placement: 'notice' | 'panel';
  readonly Component: ComponentType<UsagePanelProps>;
  help?(t: TFunction): readonly HelpExtra[];
}

/** The engines' parts of the usage screen. */
export const usagePanels: Registry<UsagePanel> = createRegistry('usage panels');

/** The anchor of an engine's panel — what its notice scrolls to. */
export function usagePanelAnchor(id: string): string {
  return `usage-panel-${id.replaceAll('.', '-')}`;
}
