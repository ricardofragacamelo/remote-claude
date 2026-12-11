/** The short-lived subprocess helper, as the rules see it — a stand-in for `src/shared/process`. */
export function execFileText(command: string): string {
  return command;
}
