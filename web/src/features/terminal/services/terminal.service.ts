import type { TerminalListPayload, TerminalProfilesPayload } from '@remote-claude/contracts';

import { api } from '@/shared/api/api';
import type { ProfilesInput, TerminalListing, TerminalProfiles } from '../types/terminal';

/** The instant a sign-in still counts as recent until — `null` once it is past, or with none. */
function recentUntil(until: string | null, now: number): string | null {
  return until !== null && Date.parse(until) > now ? until : null;
}

/**
 * The caller's live terminals in a folder, whether the terminal is on for them, the window of this
 * sign-in's step-up and the ceilings — what the panel asks before it attaches or opens anything
 * (plan 12, B-16). The folder travels in the search, never as a segment of the address.
 *
 * @throws {import('@/shared/api/errors').AppError} as `api.ts` normalised it
 */
export async function fetchTerminals(
  folder: string,
  now: () => number = Date.now,
): Promise<TerminalListing> {
  const listed = await api.get<TerminalListPayload>(
    `/terminals?${new URLSearchParams({ folder }).toString()}`,
  );

  return {
    terminals: listed.terminals.map((terminal) => ({ ...terminal })),
    enabled: listed.enabled,
    stepUpUntil: recentUntil(listed.stepUp.satisfiedUntil, now()),
    maxPerUser: listed.limits.maxPerUser,
    maxConcurrent: listed.limits.maxConcurrent,
  };
}

function toProfiles(payload: TerminalProfilesPayload): TerminalProfiles {
  return {
    profiles: payload.profiles.map((profile) => ({ ...profile, args: [...profile.args] })),
    defaultProfile: payload.defaultProfile,
    shellIntegration: payload.shellIntegration,
  };
}

/** The caller's shell profiles — the account's, the detected ones and their own (D-13). */
export async function fetchProfiles(): Promise<TerminalProfiles> {
  return toProfiles(await api.get<TerminalProfilesPayload>('/terminals/profiles'));
}

/**
 * Keeps the caller's own profiles, the default and the shell integration — all at once, as the
 * server takes them. A profile the server refuses comes back as `INVALID_INPUT`, each field that is
 * wrong in `details[]`.
 */
export async function saveProfiles(input: ProfilesInput): Promise<TerminalProfiles> {
  return toProfiles(await api.put<TerminalProfilesPayload>('/terminals/profiles', input));
}
