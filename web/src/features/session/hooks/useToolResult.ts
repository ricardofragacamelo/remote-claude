import { skipToken, useQueries, useQuery } from '@tanstack/react-query';
import type { UseQueryOptions } from '@tanstack/react-query';

import type { AppError } from '@/shared/api/errors';
import { conversationKey } from '@/shared/lib/conversation';
import type { ConversationRef } from '@/shared/lib/conversation';
import { fetchToolResult } from '../services/transcript-content.service';
import type { ToolOutput } from '../services/transcript-content.service';
import { unfoldedOf } from './loaded';

export type { ToolOutput } from '../services/transcript-content.service';

/** The whole output of a tool, once asked for — or why it did not come. */
export interface ToolResult {
  readonly output: ToolOutput | null;
  readonly isLoading: boolean;
  readonly error: AppError | null;
  retry(): void;
}

/** One tool whose whole output is wanted, and whether it may be asked for yet. */
export interface ToolResultRequest {
  readonly conversation: ConversationRef | null;
  readonly toolUseId: string;

  /** The tool has a result to read — never while it runs (S-116) — and somebody shows it. */
  readonly enabled: boolean;
}

/**
 * The read of one tool's output: the same key wherever it is asked from, so the conversation and the
 * Output tab of the panel share one answer. A finished tool's output does not change, so it is never
 * stale; a failure is not retried behind the person's back (S-115).
 */
function toolResultQuery({
  conversation,
  toolUseId,
  enabled,
}: ToolResultRequest): UseQueryOptions<ToolOutput, AppError> {
  return {
    queryKey: [
      'toolResult',
      conversation === null ? null : conversationKey(conversation),
      toolUseId,
    ],
    queryFn:
      enabled && conversation !== null
        ? ({ signal }) => fetchToolResult(conversation, toolUseId, signal)
        : skipToken,
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  };
}

/**
 * The whole output of one tool, read from the transcript when its row is unfolded (plan 22, B-29) —
 * **once** per tool: the answer is kept for as long as the row is on screen, so folding and unfolding
 * it again asks nothing (S-113).
 *
 * @param enabled the row is unfolded, and its tool has a result to read — never while it runs (S-116)
 */
export function useToolResult(
  conversation: ConversationRef | null,
  toolUseId: string,
  enabled: boolean,
): ToolResult {
  const { data, ...loaded } = unfoldedOf(
    useQuery(toolResultQuery({ conversation, toolUseId, enabled })),
  );

  return { output: data, ...loaded };
}

/**
 * The whole output of several tools at once, in the order asked — what the Output tab of the panel
 * shows of every shell command, instead of the end `tool.completed` carried (plan 12, B-18).
 */
export function useToolResults(requests: readonly ToolResultRequest[]): readonly ToolResult[] {
  return useQueries({ queries: requests.map(toolResultQuery) }).map((query) => {
    const { data, ...loaded } = unfoldedOf(query);
    return { output: data, ...loaded };
  });
}
