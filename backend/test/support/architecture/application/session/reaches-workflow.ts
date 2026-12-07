// Deliberate violation: `session` reaching `workflow`, even through its barrel. The session publishes
// facts on the bus; nothing of the core imports the workflow (ADR-027, plan 32).
import type { WorkflowPort } from '../workflow/index';

export type Reached = WorkflowPort;
