import type { WorkflowBuilderConversation } from '@remote-claude/contracts';

import type { BuilderTurn, Conversation } from '@application/workflow';
import { toGraphPayload, toIssuesPayload } from '../workflow/workflow.payload';

function turnPayload(turn: BuilderTurn): WorkflowBuilderConversation['turns'][number] {
  const proposal = turn.proposal;
  return {
    id: turn.id,
    prompt: turn.prompt,
    at: turn.at.toISOString(),
    status: turn.status,
    reply: turn.reply,
    proposal:
      proposal === null
        ? null
        : {
            yaml: proposal.yaml,
            valid: proposal.valid,
            errors: toIssuesPayload(proposal.errors),
            rounds: proposal.rounds,
            graph: proposal.graph === null ? null : toGraphPayload(proposal.graph),
          },
    failure: turn.failure === null ? null : { ...turn.failure, params: { ...turn.failure.params } },
    sent: turn.sent,
    intent: turn.intent,
    focus: turn.focus,
    attachments: [...turn.attachments],
    findings: turn.findings.map((finding) => ({ ...finding })),
  };
}

/** A conversation with the assistant, as the contract says it (plan 38, B-08). */
export function toConversationPayload(conversation: Conversation): WorkflowBuilderConversation {
  return {
    id: conversation.id,
    workflowId: conversation.workflowId,
    sessionId: conversation.sessionId,
    workspace: conversation.workspace,
    engine: conversation.engine,
    model: conversation.model,
    effort: conversation.effort,
    state: conversation.state,
    round: conversation.round,
    maxRounds: 3,
    endedReason: conversation.endedReason,
    turns: conversation.turns.map(turnPayload),
    purpose: conversation.purpose,
    runId: conversation.failure?.runId ?? null,
  };
}
