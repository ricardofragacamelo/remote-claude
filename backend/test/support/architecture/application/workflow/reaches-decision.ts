// Deliberate violation: `workflow` reaching `decision` itself rather than by the `DecisionDesk` port it
// declares (plan 32, D-27).
import type { DecisionPort } from '../decision/index';

export type Reached = DecisionPort;
