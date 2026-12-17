import type { Setting, SettingsView } from '../types/installation-settings';

/** The words the file writes beside its values, in the language on screen. */
export interface EnvFileWords {
  /** The first lines of the file, already translated. */
  readonly header: readonly string[];
  groupTitle(groupId: string, engine: string | null): string;
  settingName(setting: Setting): string;
  readonly secretFill: string;
  readonly fromCommandLine: string;
  readonly codeDefault: string;
}

const BARE = /^[^\s#'"`\\]*$/;

/** A value written so `process.loadEnvFile` and Compose read it back as it is. */
export function quoteValue(value: string): string {
  if (BARE.test(value)) {
    return value;
  }
  if (!value.includes("'")) {
    return `'${value}'`;
  }
  if (!value.includes('"') && !value.includes('\\')) {
    return `"${value}"`;
  }
  return `\`${value}\``;
}

/**
 * What the next boot would take for a variable, as a file says it: the command line's value, else
 * the one the screen stored (unless the boot refused it), else the environment's.
 */
export function fileValueOf(setting: Setting): { value: string | null; fromCommandLine: boolean } {
  if (setting.commandLineValue !== null) {
    return { value: setting.commandLineValue, fromCommandLine: true };
  }
  const stored = setting.rejectedAtBoot === null ? setting.storedValue : null;
  return { value: stored ?? setting.environmentValue, fromCommandLine: false };
}

/** The lines of one variable: its name as a comment, then the assignment. */
function linesOf(setting: Setting, words: EnvFileWords): string[] {
  const lines = [`# ${words.settingName(setting)}`];
  if (setting.secret) {
    return [...lines, `# ${words.secretFill}`, `${setting.key}=`];
  }
  const { value, fromCommandLine } = fileValueOf(setting);
  if (value === null) {
    return [
      ...lines,
      `# ${words.codeDefault}`,
      `# ${setting.key}=${quoteValue(setting.codeDefault ?? '')}`,
    ];
  }
  return [
    ...lines,
    ...(fromCommandLine ? [`# ${words.fromCommandLine}`] : []),
    `${setting.key}=${quoteValue(value)}`,
  ];
}

/**
 * A `.env` from the configuration on screen (ADR-033): every variable in the order and the groups of
 * `.env.example`, with the value the next boot would take, a secret empty — its value never leaves
 * the backend — and one with no value commented with the code's default. The same list gives the same
 * file, byte for byte.
 */
export function buildEnvFile(view: SettingsView, words: EnvFileWords): string {
  const blocks = view.groups.map((group) => {
    const settings = view.settings.filter((setting) => setting.group === group.id);
    return [
      `# --- ${words.groupTitle(group.id, group.engine)} ---`,
      '',
      ...settings.flatMap((setting) => [...linesOf(setting, words), '']),
    ].join('\n');
  });
  return `${[...words.header.map((line) => `# ${line}`), '', ...blocks].join('\n').trimEnd()}\n`;
}
