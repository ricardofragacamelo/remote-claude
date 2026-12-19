import { describe, expect, it } from 'vitest';
import type { WorkflowIssue } from '@remote-claude/contracts';

import { fieldIssues } from '@/features/workflow-editor/lib/field-issues';
import { translator } from '../../../support/render';
import { anIssue } from '../../../support/workflow-definitions';

const t = translator('en');
const words = (issue: WorkflowIssue): string => t(issue.messageKey, issue.params);

/** The findings plan 37 adds, at the paths the validator gives them (docs/architecture/shared/04). */
const FINDINGS: WorkflowIssue[] = (
  [
    {
      path: 'steps.mail.to',
      messageKey: 'workflow.error.recipientNotVerified',
      params: { to: 'x@y.z' },
    },
    {
      path: 'steps.mail.body',
      messageKey: 'workflow.error.contentWithoutOptIn',
      params: { path: 'steps.s.output.text', field: 'text' },
    },
    { path: 'steps.mail.action', messageKey: 'workflow.error.mailNotConfigured', params: {} },
    {
      path: 'steps.hook.url',
      messageKey: 'workflow.error.webhookNotAllowed',
      params: { url: 'https://e/' },
    },
    { path: 'steps.hook.body', messageKey: 'workflow.error.webhookBodyNotJson', params: {} },
    {
      path: 'trigger.cron',
      messageKey: 'workflow.error.scheduleInvalid',
      params: { field: 'cron', reason: 'syntax' },
    },
    {
      path: 'trigger.timezone',
      messageKey: 'workflow.error.scheduleInvalid',
      params: { field: 'timezone', reason: 'zone' },
    },
    {
      path: 'trigger.cron',
      messageKey: 'workflow.error.scheduleTooFrequent',
      params: { perHour: 60, limit: 10 },
    },
    {
      path: 'trigger.where.workspace',
      messageKey: 'workflow.error.scheduleWhere',
      params: { path: 'workspace' },
    },
  ] as const
).map((finding) => anIssue(finding));

describe('the findings of mail, webhook and schedule land on their field, translated — plan 37, S-99', () => {
  it('puts the mail’s on the fields of its step', () => {
    const mail = fieldIssues(FINDINGS, 'mail', words);
    expect(mail.at('to')).toEqual([t('workflow.error.recipientNotVerified', { to: 'x@y.z' })]);
    expect(mail.at('body')).toEqual([
      t('workflow.error.contentWithoutOptIn', { path: 'steps.s.output.text', field: 'text' }),
    ]);
    expect(mail.at('action')).toEqual([t('workflow.error.mailNotConfigured')]);
  });

  it('puts the webhook’s on the fields of its step', () => {
    const hook = fieldIssues(FINDINGS, 'hook', words);
    expect(hook.at('url')).toEqual([t('workflow.error.webhookNotAllowed', { url: 'https://e/' })]);
    expect(hook.at('body')).toEqual([t('workflow.error.webhookBodyNotJson')]);
    expect(hook.at('to')).toEqual([]);
  });

  it('puts the schedule’s on the trigger of the top, the where’s inside it', () => {
    const top = fieldIssues(FINDINGS, null, words);
    expect(top.at('trigger.cron')).toEqual([
      t('workflow.error.scheduleInvalid', { field: 'cron', reason: 'syntax' }),
      t('workflow.error.scheduleTooFrequent', { perHour: 60, limit: 10 }),
    ]);
    expect(top.at('trigger.timezone')).toHaveLength(1);
    expect(top.under('trigger.where')).toEqual([
      {
        path: 'trigger.where.workspace',
        text: t('workflow.error.scheduleWhere', { path: 'workspace' }),
      },
    ]);
    for (const text of top.at('trigger.cron')) {
      expect(text).not.toMatch(/workflow\.error/);
    }
  });
});
