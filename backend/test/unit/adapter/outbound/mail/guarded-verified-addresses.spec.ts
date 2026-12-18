import { describe, expect, it } from 'vitest';

import { UserId } from '@domain/auth';
import { GuardedVerifiedAddresses } from '@adapter/outbound/mail/guarded-verified-addresses';
import { RecordingLogger } from '../../../../support/fakes/recording-logger';

const OWNER = UserId.create('auth|owner');

describe('recording the address on the authentication path — plan 37, B-04', () => {
  it('passes the address on, and never fails the request when keeping it fails', async () => {
    const seen: string[] = [];
    const recording = new RecordingLogger();
    const ok = new GuardedVerifiedAddresses(
      { seen: (_user, address) => Promise.resolve(void seen.push(address)) },
      recording.logger,
    );
    await ok.seen(OWNER, 'owner@example.com', null);
    expect(seen).toEqual(['owner@example.com']);

    const failing = new GuardedVerifiedAddresses(
      { seen: () => Promise.reject(new Error('database down')) },
      recording.logger,
    );
    await expect(failing.seen(OWNER, 'owner@example.com', null)).resolves.toBeUndefined();
    expect(recording.withOp('mail.address.record')[0]).toMatchObject({ level: 'warn' });
    expect(JSON.stringify(recording.lines)).not.toContain('owner@example.com');
  });
});
