import type { DeliveryAttemptResult } from '../delivery-ledger';

/** One mail of a step, before it is rendered: the owner's address, the Markdown, the attachments. */
export interface WorkflowMailMessage {
  readonly to: string;
  readonly messageId: string;
  readonly subject: string;
  /** The body — the user's Markdown, the run's when it is included, the footer. */
  readonly markdown: string;
  readonly attachments: readonly {
    readonly name: string;
    readonly contentType: string;
    readonly bytes: Uint8Array;
  }[];
}

/**
 * The mail of the workflows (plan 37, B-06; docs/architecture/backend/03-modules.md#mail): declared
 * here and implemented over the use cases of `mail` — `workflow → mail`, and `mail` never imports
 * `workflow`.
 */
export interface WorkflowMail {
  /** Whether a server is set. */
  configured(): boolean;
  /** The owner's verified address now — `null` before one was seen (D-07). */
  address(userId: string): Promise<string | null>;
  /** A fresh `Message-ID`, made before the delivery is written (D-16). */
  messageId(): string;
  /** One attempt — rendered as sanitised HTML and plain text (D-08) — and what it came to. */
  send(message: WorkflowMailMessage): Promise<DeliveryAttemptResult>;
}
