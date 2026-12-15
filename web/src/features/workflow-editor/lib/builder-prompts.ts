import type { WorkflowBuilderConversation } from '@remote-claude/contracts';

/** What one prompt of the assistant's session was to the person (plan 39, D-11). */
export type PromptPlace =
  | { readonly kind: 'request'; readonly turn: number }
  | { readonly kind: 'correction'; readonly turn: number; readonly round: number };

/**
 * The place of each prompt the session got, in order: each turn sent its request, then one prompt per
 * round of correction — `sent` says how many. A prompt past them is none of the conversation's.
 */
export function placesOf(turns: WorkflowBuilderConversation['turns']): readonly PromptPlace[] {
  return turns.flatMap((turn, index) =>
    Array.from({ length: turn.sent }, (_, at): PromptPlace =>
      at === 0 ? { kind: 'request', turn: index } : { kind: 'correction', turn: index, round: at },
    ),
  );
}
