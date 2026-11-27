import { describe, expect, it } from 'vitest';

import { UserId, isWebOrigin } from '@domain/auth';
import type { Principal } from '@domain/auth';

const WEB_CLIENT_ID = 'remote-claude-web';

function principal(clientId: string | null, installId: string | null): Principal {
  return { userId: UserId.create('auth|owner'), clientId, installId, authTime: null };
}

describe('isWebOrigin — plan 12, D-09', () => {
  it('accepts a token issued to the web client, with no installation declared — S-11', () => {
    expect(isWebOrigin(principal(WEB_CLIENT_ID, null), WEB_CLIENT_ID)).toBe(true);
  });

  it('refuses a connection that declares an installation — the app, however it labels itself', () => {
    expect(isWebOrigin(principal(WEB_CLIENT_ID, 'device-1'), WEB_CLIENT_ID)).toBe(false);
  });

  it('refuses a token issued to another client, even with no installation declared', () => {
    expect(isWebOrigin(principal('remote-claude-mobile', null), WEB_CLIENT_ID)).toBe(false);
  });

  it('refuses a token that carries no `azp` claim at all', () => {
    expect(isWebOrigin(principal(null, null), WEB_CLIENT_ID)).toBe(false);
  });
});
