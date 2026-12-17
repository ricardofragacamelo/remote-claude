import { z } from 'zod';

import { ATTACHMENTS_MAX, BUILDER_INTENTS, BUILDER_PURPOSES } from '@application/workflow';
import { WORKFLOW_TEXT_MAX, workflowIdSchema } from '../workflow/workflow.dto';

/** The longest request a person sends the assistant (plan 38, S-04). */
export const BUILDER_PROMPT_MAX = 4000;

/** A conversation's id, as a route names it. */
export const conversationIdSchema = z.string().regex(/^[0-9A-Za-z-]{1,64}$/);

/**
 * What each purpose needs to open (plan 41, D-01, D-18): a workflow and a folder to help with one or to
 * review it, only the folder to write a new one, only the run to explain why it failed.
 */
function missingOf(body: {
  purpose: string;
  workflowId: string | null;
  workspace: string | null;
  runId: string | null;
}): readonly string[] {
  const { purpose, workflowId, workspace, runId } = body;
  const onRun = purpose === 'diagnose';
  const onWorkflow = purpose === 'build' || purpose === 'review';
  return [
    ...(onWorkflow && workflowId === null ? ['workflowId'] : []),
    ...(purpose === 'create' && workflowId !== null ? ['workflowId'] : []),
    ...(!onRun && workspace === null ? ['workspace'] : []),
    ...(onRun === (runId === null) ? ['runId'] : []),
  ];
}

/**
 * What a conversation opens with (plan 38, S-03; plan 41, S-06): what it is for, the workflow, the
 * folder, the agent with its model and effort, the language, the run that failed.
 */
export const openConversationSchema = z
  .object({
    purpose: z.enum(BUILDER_PURPOSES).default('build'),
    workflowId: workflowIdSchema.nullable().default(null),
    workspace: z.string().trim().min(1).max(4096).nullable().default(null),
    engine: z.string().trim().min(1).max(64).nullable().default(null),
    model: z.string().trim().min(1).max(200).nullable().default(null),
    effort: z.string().trim().min(1).max(64).nullable().default(null),
    locale: z.enum(['en', 'pt-BR']),
    runId: z.string().trim().min(1).max(128).nullable().default(null),
  })
  .strict()
  .superRefine((body, context) => {
    for (const field of missingOf(body)) {
      context.addIssue({ code: 'custom', path: [field], message: `not for ${body.purpose}` });
    }
  });

export type OpenConversationDto = z.infer<typeof openConversationSchema>;

/**
 * One request to the assistant (plan 38, S-04; plan 41, S-05): what is asked, the text in the editor
 * now, what is wanted of it, the step it is about and the files it mentions.
 */
export const builderTurnSchema = z
  .object({
    prompt: z.string().trim().min(1).max(BUILDER_PROMPT_MAX),
    yaml: z.string().max(WORKFLOW_TEXT_MAX),
    intent: z.enum(BUILDER_INTENTS).default('build'),
    focus: z.string().min(1).max(128).nullable().default(null),
    attachments: z.array(z.string().min(1).max(512)).max(ATTACHMENTS_MAX).default([]),
  })
  .strict();

export type BuilderTurnDto = z.infer<typeof builderTurnSchema>;

/** The workflow a conversation is handed to (plan 41, D-06). */
export const bindConversationSchema = z.object({ workflowId: workflowIdSchema }).strict();

export type BindConversationDto = z.infer<typeof bindConversationSchema>;
