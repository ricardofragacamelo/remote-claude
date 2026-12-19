/**
 * The search of `/settings/$section`: `group` — a group of the section the link means, opened and
 * brought into view (Settings › Email leads to the group "Email and webhooks" of the variables, plan
 * 37, B-15). Anything else, or a value that is not a name, is dropped: the link still opens the
 * section.
 */
export interface SettingsSearch {
  readonly group?: string;
}

const NAME = /^[A-Za-z][A-Za-z0-9]{0,63}$/;

/** The search of a settings address, read from what the router parsed. */
export function readSettingsSearch(raw: Record<string, unknown>): SettingsSearch {
  const group = raw['group'];
  return typeof group === 'string' && NAME.test(group) ? { group } : {};
}
