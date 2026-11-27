import { useTerminalCommands } from '../hooks/useTerminalCommands';

/** Declares the terminal's commands while a folder's workbench is on screen. Renders nothing. */
export function TerminalCommands({ folder }: { readonly folder: string }): null {
  useTerminalCommands(folder);
  return null;
}
