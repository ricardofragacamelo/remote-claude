import { useCallback, useEffect } from 'react';

import { navigation } from '@/shared/lib/navigation';
import { logger } from '@/shared/logging/logger';
import { beginLogin, endSession, providerLogoutUrl, renewSession } from '../services/auth.service';
import { displayNameOf } from '../services/identity';
import { renewalDelay, useAuthStore } from '../store/auth.store';
import type { AuthSession } from '../types/session';

/** What a component knows about the sign-in. Not one word of it mentions OIDC. */
export interface Auth {
  readonly userId: string | null;

  /** What to call whoever is signed in — for the account menu, never for a decision. */
  readonly displayName: string | null;
  readonly isAuthenticated: boolean;
  readonly isResolving: boolean;
  readonly accessToken: string | null;
  login(returnTo: string): Promise<void>;

  /**
   * Signs in **again**, typing the credential — what opening a terminal asks for (plan 12, D-02).
   * The provider is told the most the last sign-in may be old; the browser leaves for it.
   */
  reauthenticate(returnTo: string, maxAgeSeconds: number): Promise<void>;
  logout(): Promise<void>;
}

/**
 * The sign-in, as the components see it.
 *
 * Renewal is **proactive** — around four fifths of the way through the token's life. Waiting for a
 * `401` turns every ordinary expiry into a visible failure.
 */
export function useAuth(): Auth {
  const status = useAuthStore((state) => state.status);
  const session = useAuthStore((state) => state.session);
  const signedIn = useAuthStore((state) => state.signedIn);
  const signedOut = useAuthStore((state) => state.signedOut);

  // On first load, a refresh cookie may already exist: try once before deciding nobody is here.
  useEffect(() => {
    if (status !== 'unknown') {
      return;
    }

    let cancelled = false;

    void renewSession()
      .then((renewed: AuthSession) => {
        if (!cancelled) {
          signedIn(renewed);
        }
      })
      .catch(() => {
        if (!cancelled) {
          signedOut();
        }
      });

    return () => {
      cancelled = true;
    };
  }, [status, signedIn, signedOut]);

  useEffect(() => {
    if (session === null) {
      return;
    }

    const timer = setTimeout(() => {
      void renewSession()
        .then(signedIn)
        .catch(() => {
          // A failed renewal is the end of the session; recovering in silence would hide it.
          logger.warn({ op: 'auth.token' }, 'renewal failed — signing out');
          signedOut();
        });
    }, renewalDelay(session));

    return () => clearTimeout(timer);
  }, [session, signedIn, signedOut]);

  const login = useCallback(async (returnTo: string) => {
    navigation.assign(await beginLogin(returnTo));
  }, []);

  const reauthenticate = useCallback(async (returnTo: string, maxAgeSeconds: number) => {
    navigation.assign(await beginLogin(returnTo, sessionStorage, fetch, maxAgeSeconds));
  }, []);

  /**
   * Signs out, in the order that leaves nothing behind (docs/architecture/web/07-auth.md#logout):
   * the cookie and the state here first — they are what protects this machine, and they go even
   * when the backend cannot be reached — and only then the provider's session, which is a page the
   * browser leaves for.
   */
  const logout = useCallback(async () => {
    const idToken = useAuthStore.getState().session?.idToken ?? null;

    try {
      await endSession();
    } catch (error) {
      logger.warn({ op: 'auth.logout', err: error }, 'the refresh cookie could not be dropped');
    }

    signedOut();
    logger.info({ op: 'auth.logout' }, 'signed out');

    const url = await providerLogoutUrl(idToken);
    if (url !== null) {
      navigation.assign(url);
    }
  }, [signedOut]);

  return {
    userId: session?.userId ?? null,
    displayName: session === null ? null : displayNameOf(session),
    isAuthenticated: status === 'authenticated',
    isResolving: status === 'unknown',
    accessToken: session?.accessToken ?? null,
    login,
    reauthenticate,
    logout,
  };
}
