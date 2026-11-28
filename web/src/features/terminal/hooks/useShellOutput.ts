import { useCallback, useRef, useSyncExternalStore } from 'react';
import { useStore } from 'zustand';

import {
  hasToolResult,
  liveSessionStoreOf,
  usePanelSessions,
  useToolResults,
} from '@/features/session';
import type { ToolExecution, ToolResult } from '@/features/session';
import type { ConversationRef } from '@/shared/lib/conversation';
import { outputStore } from '../store/output.store';

/** One shell command an agent ran, in a session this folder tab observes. */
export interface ShellRun {
  readonly sessionId: string;

  /** The conversation the session is, once it said — what the whole output is read from. */
  readonly conversation: ConversationRef | null;
  readonly tool: ToolExecution;
}

/** A run on the tab, with its whole output. */
export interface ShownRun extends ShellRun {
  /**
   * The whole output — read once the command finished, like the conversation reads it when its row
   * unfolds; until then, the end `tool.completed` carried is what there is.
   */
  readonly result: ToolResult;
}

/** The Output tab of a folder tab (plan 12, B-18). */
export interface ShellOutput {
  /** Whether the folder tab observes any session at all — without one, the tab says where they come from. */
  readonly observing: boolean;
  readonly runs: readonly ShownRun[];
  readonly follow: boolean;
  setFollow(follow: boolean): void;

  /** Takes the runs shown off the tab — the sessions keep them. */
  clear(): void;
}

/** What a session's store holds that the runs are made of — compared to tell a change. */
interface SessionInput {
  readonly tools: readonly ToolExecution[];
  readonly conversation: ConversationRef | null;
}

/**
 * The kind the Output tab shows: the agent's shell commands, chosen by the canonical `kind` the
 * backend decides — never by an engine's own name for the tool (D-14, ADR-025).
 */
export const SHELL_KIND = 'shell';

/**
 * The shell commands of the sessions this folder tab observes — the ones of its agent panel — as
 * their stores already hold them: what each said while it ran (`tool.progress`) and the end of its
 * output (`tool.completed`), and the conversation each is of — the whole output is read from it.
 * Nothing is attached here: a session the tab does not observe is not shown, and the tab not on
 * screen keeps its sessions attached anyway.
 */
export function useShellOutput(folder: string): ShellOutput {
  const sessions = usePanelSessions(folder);
  const key = sessions.join('\n');
  const output = outputStore(folder);
  const { cleared, follow } = useStore(output);
  const last = useRef<{ inputs: readonly SessionInput[]; runs: readonly ShellRun[] }>({
    inputs: [],
    runs: [],
  });

  const subscribe = useCallback(
    (notify: () => void) => {
      const stops = (key === '' ? [] : key.split('\n')).map((id) =>
        liveSessionStoreOf(id).subscribe(notify),
      );
      return () => {
        for (const stop of stops) stop();
      };
    },
    [key],
  );

  const snapshot = useCallback((): readonly ShellRun[] => {
    const ids = key === '' ? [] : key.split('\n');
    const inputs = ids.map((id): SessionInput => {
      const { tools, conversation } = liveSessionStoreOf(id).getState();
      return { tools, conversation };
    });
    const previous = last.current;

    if (
      inputs.length === previous.inputs.length &&
      inputs.every(
        (input, index) =>
          input.tools === previous.inputs[index]?.tools &&
          input.conversation === previous.inputs[index].conversation,
      )
    ) {
      return previous.runs;
    }

    const runs = inputs.flatMap(({ tools, conversation }, index) =>
      tools
        .filter((tool) => tool.kind === SHELL_KIND)
        .map((tool) => ({ sessionId: String(ids[index]), conversation, tool })),
    );
    last.current = { inputs, runs };
    return runs;
  }, [key]);

  const runs = useSyncExternalStore(subscribe, snapshot);
  const shown = runs.filter((run) => !cleared.has(run.tool.toolUseId));
  const results = useToolResults(
    shown.map((run) => ({
      conversation: run.conversation,
      toolUseId: run.tool.toolUseId,
      enabled: hasToolResult(run.tool),
    })),
  );

  return {
    observing: sessions.length > 0,
    // One result per run asked, in the same order: the two lists are made together.
    runs: results.map((result, index) => ({ ...(shown[index] as ShellRun), result })),
    follow,
    setFollow(next) {
      output.setState({ follow: next });
    },
    clear() {
      output.setState({ cleared: new Set([...cleared, ...runs.map((run) => run.tool.toolUseId)]) });
    },
  };
}
