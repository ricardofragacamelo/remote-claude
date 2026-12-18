import { sameAddress } from '@domain/mail';

import type { WorkflowStep } from '../value-objects/workflow-definition.value-object';
import type { WorkflowIssue } from '../value-objects/workflow-issue.value-object';
import { contentWithoutOptIn } from './delivery-content';

/**
 * What the validation knows of the mail of this installation and of the workflow's owner (plan 37,
 * B-06): whether a server is set, and the owner's verified address — `null` before one was seen.
 */
export interface MailSnapshot {
  readonly configured: boolean;
  readonly address: string | null;
}

/** The fields of an `email.send` a template may fill — and read content in. */
const MAIL_TEXT_FIELDS = ['subject', 'body'] as const;

/** `to` of an `email.send`, as written — `me` when absent. */
export function recipientOf(step: WorkflowStep): string {
  const to = step.fields['to'];
  return typeof to === 'string' ? to : 'me';
}

/**
 * Whether [to] is the owner: `me`, or the owner's current address written out — compared without
 * case (D-07). Any other, or any address when the owner has none, is not.
 */
export function isOwner(to: string, address: string | null): boolean {
  return to === 'me' || (address !== null && sameAddress(to, address));
}

/**
 * The rules of an `email.send` (plan 37, B-06; proposal §6.10): the mail is switched on
 * (`mailNotConfigured`, S-23), it goes to the owner and nobody else (`recipientNotVerified`, S-20,
 * S-21), and it reads no content without `includeContent: true` (`contentWithoutOptIn`, S-24). With
 * no snapshot of the mail, the mail is off — never assumed on.
 */
export function checkEmailStep(
  step: WorkflowStep,
  mail: MailSnapshot | undefined,
): readonly WorkflowIssue[] {
  const issues: WorkflowIssue[] = [];
  if (mail?.configured !== true) {
    issues.push({
      path: [...step.path, 'action'],
      messageKey: 'workflow.error.mailNotConfigured',
      params: {},
    });
  }
  const to = recipientOf(step);
  if (!isOwner(to, mail?.address ?? null)) {
    issues.push({
      path: [...step.path, 'to'],
      messageKey: 'workflow.error.recipientNotVerified',
      params: { to },
    });
  }
  return [...issues, ...contentWithoutOptIn(step, MAIL_TEXT_FIELDS)];
}
