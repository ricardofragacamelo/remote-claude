// Deliberate violation: `usage` reaching `session`, even through its barrel. The arrow is session →
// usage, by the ports `session` declares; the other way closes a cycle (plan 16, B-01, S-01).
import type { SomePort } from '../session/index';

export type Reached = SomePort;
