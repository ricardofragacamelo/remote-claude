/**
 * Public surface of the `terminal` feature (plan 12, F2): the integrated terminal of the bottom
 * panel, its Output tab and Settings › Terminal.
 *
 * Importing it puts the terminal in the places of the shell it fills (`./register`), at load.
 */
import './register';

export { KeepTerminalsAttached } from './components/KeepTerminalsAttached';
export { TerminalCommands } from './components/TerminalCommands';
export { forgetTerminals } from './hooks/terminal-controller';
