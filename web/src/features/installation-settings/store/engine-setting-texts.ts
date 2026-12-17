import type { TFunction } from 'i18next';

import { createRegistry } from '@/shared/lib/registry';
import type { RegistryEntry } from '@/shared/lib/registry';

/** Which text of a variable or a group. */
export type SettingTextField = 'name' | 'help' | 'impact' | 'group' | 'groupHelp';

/**
 * The texts of an engine's own variables, from its own catalogue namespace (ADR-033): the core
 * never names an engine, so the extension that owns a variable says where its texts are.
 */
export interface EngineSettingTexts extends RegistryEntry {
  /** The engine, opaque — as the backend sends it on each variable. */
  readonly id: string;

  /**
   * The text of `field` for the variable or group `id`, translated — each field a
   * ``t(`engines.<engine>.envName.${id}`)`` of the extension's own, so `pnpm i18n:check` sees the
   * prefixes it reads.
   */
  textOf(field: SettingTextField, id: string, t: TFunction): string;
}

/** Where each engine's extension registers the texts of its variables. */
export const engineSettingTexts = createRegistry<EngineSettingTexts>('engine setting texts');
