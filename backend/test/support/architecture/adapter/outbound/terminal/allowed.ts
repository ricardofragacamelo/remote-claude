import { spawn } from 'node-pty';

/** The one place `node-pty` is allowed. */
export const run = spawn;
