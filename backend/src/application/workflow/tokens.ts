/** The ports of the workflow, as the composition names them (plan 32). */
export const WORKFLOW_REPOSITORY = Symbol('WorkflowRepository');
export const WORKFLOW_RUN_REPOSITORY = Symbol('WorkflowRunRepository');
export const WORKFLOW_SESSIONS = Symbol('WorkflowSessions');
export const DECISION_DESK = Symbol('DecisionDesk');
export const WORKFLOW_EXCHANGE_CODEC = Symbol('WorkflowExchangeCodec');
/** Whether a conversation an imported run names can be read here (plan 33, B-17). */
export const RUN_CONVERSATIONS = Symbol('RunConversations');
