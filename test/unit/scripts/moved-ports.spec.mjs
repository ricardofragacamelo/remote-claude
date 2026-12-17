import { describe, expect, it } from 'vitest';

import { withMovedPorts } from '../../../scripts/lib/stack.mjs';

const fixed = { postgres: 5432, keycloak: 8180, backend: 3000, web: 5173 };
const env = {
  DATABASE_URL: 'postgresql://remote_claude:remote_claude@localhost:5432/remote_claude',
  OIDC_ISSUER: 'http://localhost:8180/realms/remote-claude',
};

describe('the addresses of .env when `pnpm dev` swaps a busy port', () => {
  it('moves the database and the issuer with the ports they name', () => {
    const moved = withMovedPorts(env, fixed, { ...fixed, postgres: 37509, keycloak: 43299 });

    expect(moved['DATABASE_URL']).toBe(
      'postgresql://remote_claude:remote_claude@localhost:37509/remote_claude',
    );
    expect(moved['OIDC_ISSUER']).toBe('http://localhost:43299/realms/remote-claude');
  });

  it('changes nothing when no port moved', () => {
    expect(withMovedPorts(env, fixed, fixed)).toEqual(env);
  });

  it('moves only the address of the port that moved', () => {
    const moved = withMovedPorts(env, fixed, { ...fixed, postgres: 40000 });

    expect(moved['DATABASE_URL']).toContain('@localhost:40000/');
    expect(moved['OIDC_ISSUER']).toBe(env.OIDC_ISSUER);
  });

  it('leaves an address on another host as somebody wrote it', () => {
    const remote = { DATABASE_URL: 'postgresql://u:p@db.internal:5432/app' };

    expect(withMovedPorts(remote, fixed, { ...fixed, postgres: 40000 })).toEqual(remote);
  });

  it('leaves an address on another port as somebody wrote it', () => {
    const own = { DATABASE_URL: 'postgresql://u:p@localhost:6543/app' };

    expect(withMovedPorts(own, fixed, { ...fixed, postgres: 40000 })).toEqual(own);
  });

  it('reads an issuer with no port as the scheme default, which no fixed port is', () => {
    const plain = { OIDC_ISSUER: 'http://localhost/realms/remote-claude' };

    expect(withMovedPorts(plain, fixed, { ...fixed, keycloak: 43299 })).toEqual(plain);
  });

  it('moves an address on 127.0.0.1 too, and ignores one that does not parse', () => {
    const moved = withMovedPorts(
      { DATABASE_URL: 'postgresql://u:p@127.0.0.1:5432/app', OIDC_ISSUER: 'not a url' },
      fixed,
      { ...fixed, postgres: 40000, keycloak: 43299 },
    );

    expect(moved['DATABASE_URL']).toBe('postgresql://u:p@127.0.0.1:40000/app');
    expect(moved['OIDC_ISSUER']).toBe('not a url');
  });

  it('leaves a variable that is not there out', () => {
    expect(withMovedPorts({}, fixed, { ...fixed, postgres: 40000 })).toEqual({});
  });
});
