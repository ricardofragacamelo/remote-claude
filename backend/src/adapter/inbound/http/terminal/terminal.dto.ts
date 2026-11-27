import { z } from 'zod';

import type { TerminalListPayload, TerminalProfilesPayload } from '@remote-claude/contracts';

import type { ListedTerminals, TerminalProfilesView } from '@application/terminal';
import { toTerminalPayload } from '../../terminal.payload';
import { folderPath } from '../workspace/workspace.dto';

/** What `GET /terminals` is asked. */
export const listTerminalsSchema = z.object({ folder: folderPath });

export type ListTerminalsQueryDto = z.infer<typeof listTerminalsSchema>;

/** What `GET /terminals` answers. */
export function toTerminalListDto(listed: ListedTerminals): TerminalListPayload {
  return {
    terminals: listed.terminals.map(toTerminalPayload),
    enabled: listed.enabled,
    stepUp: { satisfiedUntil: listed.stepUp.satisfiedUntil?.toISOString() ?? null },
    limits: listed.limits,
  };
}

/**
 * What `PUT /terminals/profiles` takes — the shape only. Every rule about the values (absolute,
 * executable, unique, within the ceilings) is the domain's, so it answers with the field that broke
 * it in `details[]` (S-113).
 */
export const saveTerminalProfilesSchema = z
  .object({
    custom: z.array(
      z.object({ name: z.string(), path: z.string(), args: z.array(z.string()) }).strict(),
    ),
    defaultProfile: z.string().nullable(),
    shellIntegration: z.boolean(),
  })
  .strict();

export type SaveTerminalProfilesDto = z.infer<typeof saveTerminalProfilesSchema>;

/** What `GET` and `PUT /terminals/profiles` answer. */
export function toTerminalProfilesDto(view: TerminalProfilesView): TerminalProfilesPayload {
  return {
    profiles: view.profiles.map((profile) => ({
      name: profile.name,
      path: profile.path,
      args: [...profile.args],
      source: profile.source,
    })),
    defaultProfile: view.defaultProfile,
    shellIntegration: view.shellIntegration,
  };
}
