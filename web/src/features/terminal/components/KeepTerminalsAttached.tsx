import { useKeepTerminals } from '../hooks/useKeepTerminals';

/**
 * Keeps a folder tab's terminals attached while the tab is open — on screen or not (S-125). Renders
 * nothing; the tab closed lets go of them.
 */
export function KeepTerminalsAttached({ folder }: { readonly folder: string }): null {
  useKeepTerminals(folder);
  return null;
}
