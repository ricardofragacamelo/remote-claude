import type { Principal } from '../value-objects/principal.value-object';

/**
 * Whether `principal` is reaching in from the web client, and only the web client (plan 12, D-09).
 *
 * `installId` is what the app always sends and the browser never does; `clientId` (`azp`) is the
 * provider's own signature on which client the token was issued to. Neither alone proves anything —
 * a script can skip sending `installId`, and a stray `azp` means nothing without it — so the rule
 * requires both: no installation declared, **and** a token issued to the web's own client id.
 *
 * What this does not prove, and the ADR-017 says so without euphemism: the web client is public
 * (PKCE, no secret), so whoever already holds the user's own credentials can run the web's login
 * flow from a script. "Only the web" keeps a lost phone from being a shell; it is not a barrier
 * against the user themselves.
 *
 * @param principal the caller
 * @param webClientId the `OIDC_CLIENT_ID_WEB` this installation was configured with
 */
export function isWebOrigin(principal: Principal, webClientId: string): boolean {
  return principal.installId === null && principal.clientId === webClientId;
}
