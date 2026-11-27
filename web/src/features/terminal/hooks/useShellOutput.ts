import { useCallback, useRef, useSyncExternalStore } from 'react';
import { useStore } from 'zustand';

import { liveSessionStoreOf, usePanelSessions } from '@/features/session';
import type { ToolExecution } from '@/features/session';
import { outputStore } from '../store/output.store';

/** One shell command an agent ran, in a session this folder tab observes. */
export interface ShellRun {
  readonly sessionId: string;
  readonly tool: ToolExecution;
}

/** The Output tab of a folder tab (plan 12, B-18). */
export interface ShellOutput {
  /** Whether the folder tab observes any session at all — without one, the tab says where they come from. */
  readonly observing: boolean;
  readonly runs: readonly ShellRun[];
  readonly follow: boolean;
  setFollow(follow: boolean): void;

  /** Takes the runs shown off the tab — the sessions keep them. */
  clear(): void;
}

/**
 * The kind the Output tab shows: the agent's shell commands, chosen by the canonical `kind` the
 * backend decides — never by an engine's own name for the tool (D-14, ADR-025).
 */
export const SHELL_KIND = 'shell';

/**
 * The shell commands of the sessions this folder tab observes — the ones of its agent panel — as
 * their stores already hold them: what each said while it ran (`tool.progress`) and the end of its
 * output (`tool.completed`). Nothing is attached here: a session the tab does not observe is not
 * shown, and the tab not on screen keeps its sessions attached anyway.
 */
export function useShellOutput(folder: string): ShellOutput {
  const sessions = usePanelSessions(folder);
  const key = sessions.join('\n');
  const output = outputStore(folder);
  const { cleared, follow } = useStore(output);
  const last = useRef<{ inputs: readonly (readonly ToolExecution[])[]; runs: readonly ShellRun[] }>(
    {
      inputs: [],
      runs: [],
    },
  );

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
    const inputs = ids.map((id) => liveSessionStoreOf(id).getState().tools);
    const previous = last.current;

    if (
      inputs.length === previous.inputs.length &&
      inputs.every((tools, index) => tools === previous.inputs[index])
    ) {
      return previous.runs;
    }

    const runs = inputs.flatMap((tools, index) =>
      tools
        .filter((tool) => tool.kind === SHELL_KIND)
        .map((tool) => ({ sessionId: String(ids[index]), tool })),
    );
    last.current = { inputs, runs };
    return runs;
  }, [key]);

  const runs = useSyncExternalStore(subscribe, snapshot);

  return {
    observing: sessions.length > 0,
    runs: runs.filter((run) => !cleared.has(run.tool.toolUseId)),
    follow,
    setFollow(next) {
      output.setState({ follow: next });
    },
    clear() {
      output.setState({ cleared: new Set([...cleared, ...runs.map((run) => run.tool.toolUseId)]) });
    },
  };
}
