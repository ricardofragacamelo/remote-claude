import { useEffect } from 'react';

import { forgetOutput } from '../store/output.store';
import { forgetTerminals, terminalController } from './terminal-controller';

/**
 * Keeps a folder tab's terminals attached while the tab is open — on screen or not, the panel open
 * or not: on mount, the server's list of the folder's live terminals is read and each is reattached
 * (S-123, S-125). The tab closed lets go of them here.
 */
export function useKeepTerminals(folder: string): void {
  useEffect(() => {
    void terminalController(folder).load();

    return () => {
      forgetTerminals(folder);
      forgetOutput(folder);
    };
  }, [folder]);
}
