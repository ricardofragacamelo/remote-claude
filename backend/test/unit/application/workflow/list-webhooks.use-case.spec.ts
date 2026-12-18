import { describe, expect, it } from 'vitest';

import { ListWebhooksUseCase } from '@application/workflow';
import { FakeWebhookAllowlist, webhookEntry } from '../../../support/workflow/fake-webhooks';

/** `GET /webhooks/allowlist` behind the route (plan 37, B-08). */
describe('ListWebhooksUseCase', () => {
  it('lists only the entries the user is in, with the names of the headers and no value — S-45', () => {
    const list = new ListWebhooksUseCase(
      new FakeWebhookAllowlist([
        webhookEntry({
          label: 'CI',
          users: ['auth|ana'],
          headers: new Map([
            ['Authorization', { kind: 'file', file: '/secrets/token' }],
            ['X-Team', { kind: 'literal', value: 'platform' }],
          ]),
        }),
        webhookEntry({ label: 'Hidden', users: ['auth|bruno'] }),
        webhookEntry({ label: 'Nobody', users: [] }),
      ]),
    );

    const entries = list.execute('auth|ana');

    expect(entries).toEqual([
      {
        label: 'CI',
        origin: 'https://ci.example.com',
        pathPrefix: '/hooks/',
        headers: ['Authorization', 'X-Team'],
      },
    ]);
    expect(JSON.stringify(entries)).not.toMatch(/platform|secrets/);
    expect(list.execute('auth|carla')).toEqual([]);
  });
});
