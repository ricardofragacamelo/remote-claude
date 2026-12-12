// Deliberate violation: `permission` reaching `workflow`. The permission module declares the
// `QuestionResponder` and the workflow implements it in an adapter; a workflow answers through the
// permission module's own use cases, never the other way round (plan 35, ADR-030).
import type { WorkflowPort } from '../workflow/index';

export type Reached = WorkflowPort;
