// Deliberate violation: `session` reaching the inside of `usage` instead of its barrel (plan 16, S-01).
import type { UsageThing } from '../usage/internal/thing';

export type Reached = UsageThing;
