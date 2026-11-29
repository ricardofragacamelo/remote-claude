/**
 * The title of a conversation, as the history shows it — read only, for a row of the screen
 * (plan 16, B-09). It never throws: a history that cannot answer, or a conversation that is gone,
 * is `null`, and the screen shows a short id instead (S-43).
 */
export interface ConversationTitles {
  titleOf(conversation: ConversationToName): Promise<string | null>;
}

/** Which conversation to name, whose, and in which folder it ran. */
export interface ConversationToName {
  readonly userId: string;
  readonly engine: string;
  readonly conversationId: string;
  readonly folder: string;
}

export const CONVERSATION_TITLES = Symbol('ConversationTitles');
