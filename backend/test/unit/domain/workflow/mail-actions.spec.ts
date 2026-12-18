import { describe, expect, it } from 'vitest';

import {
  checkEmailStep,
  contentRead,
  contentWithoutOptIn,
  isOwner,
  recipientOf,
  validateSemantics,
} from '@domain/workflow';
import type { MailSnapshot, WorkflowStep } from '@domain/workflow';
import { step } from '../../../support/workflow/action-context';
import { definitionOf, snapshot, workflowText } from '../../../support/workflow/workflows';

const ON: MailSnapshot = { configured: true, address: 'owner@example.com' };

function mailStep(fields: Record<string, unknown>): WorkflowStep {
  return step({ subject: 's', body: 'b', ...fields }, 'mail', 'email.send');
}

function errors(fields: Record<string, unknown>, mail: MailSnapshot | undefined = ON) {
  return checkEmailStep(mailStep(fields), mail).map((issue) => [
    issue.path.join('.'),
    issue.messageKey,
    issue.params,
  ]);
}

describe('the recipient of an email.send — plan 37, B-06, D-07', () => {
  it('sends to me when to is absent or me, and to the owner’s address written out — S-19, S-20', () => {
    expect(recipientOf(mailStep({}))).toBe('me');
    expect(errors({})).toEqual([]);
    expect(errors({ to: 'me' })).toEqual([]);
    expect(errors({ to: 'Owner@Example.com' })).toEqual([]);
    expect(isOwner('me', null)).toBe(true);
  });

  it('refuses anybody else, and any address when the owner has none — S-20, S-21', () => {
    expect(errors({ to: 'stranger@example.com' })).toEqual([
      ['steps.mail.to', 'workflow.error.recipientNotVerified', { to: 'stranger@example.com' }],
    ]);
    expect(errors({ to: 'owner@example.com' }, { configured: true, address: null })).toEqual([
      ['steps.mail.to', 'workflow.error.recipientNotVerified', { to: 'owner@example.com' }],
    ]);
    // A template is never an address of the owner.
    expect(errors({ to: '{{ inputs.to }}' })[0]?.[1]).toBe('workflow.error.recipientNotVerified');
  });

  it('refuses a mail switched off — and with no word of the mail, it is off — S-23', () => {
    expect(errors({}, { configured: false, address: 'owner@example.com' })).toEqual([
      ['steps.mail.action', 'workflow.error.mailNotConfigured', {}],
    ]);
    expect(checkEmailStep(mailStep({}), undefined).map((issue) => issue.messageKey)).toEqual([
      'workflow.error.mailNotConfigured',
    ]);
  });
});

describe('the content a delivery reads — plan 37, D-03', () => {
  it('needs includeContent to read what a session wrote, and is valid with it — S-24', () => {
    expect(errors({ body: 'Done: {{ steps.work.output.summary }}' })).toEqual([
      [
        'steps.mail.body',
        'workflow.error.contentWithoutOptIn',
        { path: 'steps.work.output.summary', field: 'summary' },
      ],
    ]);
    expect(errors({ body: 'Done: {{ steps.work.output.summary }}', includeContent: true })).toEqual(
      [],
    );
  });

  it('catches every content field and the notes, and none of the rest — S-25', () => {
    for (const [path, field] of [
      ['steps.a.output.text', 'text'],
      ['trigger.data.lastMessage', 'lastMessage'],
      ['steps.a.output.summary', 'summary'],
      ['steps.a.output.details', 'details'],
      ['item.handoff.status', 'handoff'],
      ['run.handoffs', 'handoffs'],
    ]) {
      expect(contentRead(`{{ ${path} }}`)).toEqual([{ path, field }]);
    }
    expect(contentRead('{{ run.items | summaries }}')).toEqual([
      { path: 'run.items', field: 'summaries' },
    ]);
    for (const path of [
      'workflow.name',
      'run.id',
      'item.label',
      'steps.summary.output.status',
      'inputs.text',
    ]) {
      expect(contentRead(`{{ ${path} }}`), path).toEqual([]);
    }
  });

  it('reads the subject and the body, and nothing that is not a text', () => {
    const issues = contentWithoutOptIn(
      step({ subject: '{{ steps.a.output.text }}', body: 7 }, 'mail', 'email.send'),
      ['subject', 'body', 'missing'],
    );
    expect(issues.map((issue) => issue.path)).toEqual([['steps', 'mail', 'subject']]);
  });

  it('is checked by the validation of the workflow, at the step', () => {
    const text = workflowText(
      'steps:\n  mail: { action: email.send, to: x@example.com, subject: s, body: "{{ run.handoffs }}" }',
    );
    const found = validateSemantics(definitionOf(text).definition, snapshot({ mail: ON }));
    expect(found.errors.map((issue) => issue.messageKey)).toEqual([
      'workflow.error.recipientNotVerified',
      'workflow.error.contentWithoutOptIn',
    ]);
  });
});
