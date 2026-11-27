import { addTextToAgentContext, useActiveAgentName } from '@/features/session';
import { folderTabStore } from '@/features/workbench';
import { terminalName } from '../lib/terminal-names';
import { terminalController } from './terminal-controller';

/** "Send selection to {agent}" (plan 12, B-19). */
export interface SendToAgent {
  /** The agent's name, as the engines name it — never written in the text (D-14). */
  readonly agent: string;

  /** Puts the selection — or the last lines — in the context of the panel's conversation. */
  send(): boolean;
}

/**
 * Hands what the person picked in the terminal to the agent's prompt, in the same folder tab — a
 * `text` item, labelled by the terminal and capped (S-148) — and shows the agent's panel. It is the
 * human choosing what goes to the prompt.
 */
export function useSendToAgent(folder: string): SendToAgent {
  const agent = useActiveAgentName(folder);

  return {
    agent,
    send() {
      const controller = terminalController(folder);
      const { terminals, active } = controller.store.getState();
      const terminal = terminals.find((each) => each.key === active);
      const context = controller.activeRuntime()?.context() ?? null;

      if (terminal === undefined || context === null) {
        return false;
      }

      addTextToAgentContext(folder, {
        label: terminalName(terminal) ?? terminal.key,
        content: context.content,
      });
      folderTabStore(folder).getState().showSecondary();
      return true;
    },
  };
}
