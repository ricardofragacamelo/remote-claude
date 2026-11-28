import type { TFunction } from 'i18next';
import type { ComponentType } from 'react';

import type { HelpExtra } from '@/shared/components/HelpPanel';
import { createRegistry } from '@/shared/lib/registry';
import type { Registry, RegistryEntry } from '@/shared/lib/registry';

/**
 * What one engine's extension brings to the health screen (plan 18, B-26, B-29, D-17): the action an
 * operator may take on that engine's group — the active probe of an agent —, the titles of the checks
 * only that engine has, and its part of the help. The screen reads this registry and never imports
 * `engines/` (ADR-025); the extension registers itself from `web/src/app/engines/`.
 */
export interface EngineHealthExtension extends RegistryEntry {
  readonly engine: string;

  /** Shown in the engine's group, to an operator only. */
  readonly Action?: ComponentType;

  /** The title key of each check only this engine has, by the check's id. */
  readonly titles?: Readonly<Record<string, string>>;

  help?(t: TFunction): HelpExtra;
}

/** The extensions of the engines on the health screen, each read by the engine that registered it. */
export const engineHealthExtensions: Registry<EngineHealthExtension> = createRegistry(
  'engine health extensions',
);
