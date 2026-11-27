import { spawn } from 'node-pty';

/** `node-pty` imported outside its adapter — forbidden by `node-pty-is-isolated`. */
export const run = spawn;
