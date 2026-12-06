// Deliberate violation: `notification` reaching `decision`, even through its barrel. It hears of a
// decision on the bus; nothing of the core imports the box (plan 31, D-01).
import type { DecisionPort } from '../decision/index';

export type Reached = DecisionPort;
