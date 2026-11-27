import { z } from 'zod';

/** The payloads of the `terminal.*` commands, as the contract declares them (plan 12). */
export const terminalSchemas = {
  open: z.object({
    folder: z.string().min(1),
    cols: z.number().int().min(2),
    rows: z.number().int().min(1),
    profile: z.string().min(1).optional(),
  }),
  attach: z.object({ terminalId: z.string().min(1) }),
  input: z.object({ terminalId: z.string().min(1), data: z.string() }),
  resize: z.object({
    terminalId: z.string().min(1),
    cols: z.number().int().min(2),
    rows: z.number().int().min(1),
  }),
  close: z.object({ terminalId: z.string().min(1) }),
  detach: z.object({ terminalId: z.string().min(1) }),
};

/** DI tokens of the terminal commands, one per `type` of the contract. */
export const TERMINAL_HANDLERS = {
  open: Symbol('terminal.open handler'),
  attach: Symbol('terminal.attach handler'),
  input: Symbol('terminal.input handler'),
  resize: Symbol('terminal.resize handler'),
  close: Symbol('terminal.close handler'),
  detach: Symbol('terminal.detach handler'),
};
