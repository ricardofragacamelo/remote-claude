/** Where a `notify` step says something (plan 32, B-28): the centre, the phone, or both. */
export const NOTIFY_CHANNELS = ['center', 'push'] as const;

export type NotifyChannel = (typeof NOTIFY_CHANNELS)[number];

/** How a `notify` step's message is drawn. */
export const NOTIFY_SEVERITIES = ['info', 'success', 'warning', 'error'] as const;

export type NotifySeverity = (typeof NOTIFY_SEVERITIES)[number];

/** The longest message a `notify` step sends — the format caps it too. */
export const NOTIFY_MESSAGE_MAX = 500;

/** A message a step sends its owner — written by them, in their workflow. */
export interface WorkflowMessage {
  readonly userId: string;
  readonly runId: string;
  /** The entry of the step in the timeline — one message per entry, however often it is sent. */
  readonly seq: number;
  readonly workflowName: string;
  readonly message: string;
  readonly severity: NotifySeverity;
  readonly channels: readonly NotifyChannel[];
}

/**
 * The `notification` module, as a `notify` step reaches it (plan 32, B-28) — `workflow` never
 * imports it.
 */
export interface WorkflowNotifier {
  /**
   * @returns the channels it reached: the centre always, when asked; the phone only when one is
   *   approved and no screen watches the run
   * @throws when the centre could not keep it
   */
  notify(message: WorkflowMessage): Promise<readonly NotifyChannel[]>;
}
