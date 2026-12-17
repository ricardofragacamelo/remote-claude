import type { TFunction } from 'i18next';

import type { SettingTextField } from '../store/engine-setting-texts';
import type { SettingTexts } from '../types/installation-settings';

/** Finds the texts of an engine's own variables — the registry, seen from here. */
export type EngineTextLookup = (
  engine: string,
) => ((field: SettingTextField, id: string, t: TFunction) => string) | undefined;

/** One text of a variable or group of the core, from `envVars.*`. */
function coreText(field: SettingTextField, id: string, t: TFunction): string {
  switch (field) {
    case 'name':
      return t(`envVars.name.${id}`);
    case 'help':
      return t(`envVars.help.${id}`);
    case 'impact':
      return t(`envVars.impact.${id}`);
    case 'group':
      return t(`envVars.group.${id}`);
    case 'groupHelp':
      return t(`envVars.groupHelp.${id}`);
  }
}

/** One text, from the core's catalogue or from the engine's that owns the variable. */
export function settingText(
  field: SettingTextField,
  target: { readonly id: string; readonly engine: string | null },
  t: TFunction,
  engines: EngineTextLookup,
): string {
  const engine = target.engine === null ? undefined : engines(target.engine);
  return engine === undefined ? coreText(field, target.id, t) : engine(field, target.id, t);
}

type Target = { readonly id: string; readonly engine: string | null };

/** The three texts of a variable, or the two of a group — named by which fields hold them. */
function textsFrom(
  fields: {
    readonly name: SettingTextField;
    readonly help: SettingTextField;
    readonly impact?: SettingTextField;
  },
  target: Target,
  t: TFunction,
  engines: EngineTextLookup,
): SettingTexts {
  const read = (field: SettingTextField | undefined): string =>
    field === undefined ? '' : settingText(field, target, t, engines);
  return { name: read(fields.name), help: read(fields.help), impact: read(fields.impact) };
}

/** The name, what it is for and what it does, of one variable. */
export function settingTexts(
  target: Target,
  t: TFunction,
  engines: EngineTextLookup,
): SettingTexts {
  return textsFrom({ name: 'name', help: 'help', impact: 'impact' }, target, t, engines);
}

/** The title and what one group is for. */
export function groupTexts(target: Target, t: TFunction, engines: EngineTextLookup): SettingTexts {
  return textsFrom({ name: 'group', help: 'groupHelp' }, target, t, engines);
}
