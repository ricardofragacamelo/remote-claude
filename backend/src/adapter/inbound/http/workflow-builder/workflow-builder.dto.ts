import { z } from 'zod';

import { WORKFLOW_TEXT_MAX, workflowIdSchema } from '../workflow/workflow.dto';

/** The longest request a person sends the assistant (plan 38, S-04). */
export const BUILDER_PROMPT_MAX = 4000;

/** A conversation's id, as a route names it. */
export const conversationIdSchema = z.string().regex(/^[0-9A-Za-z-]{1,64}$/);

/** What a conversation opens with (plan 38, S-03): the workflow, the folder, the model, the language. */
export const openConversationSchema = z
  .object({
    workflowId: workflowIdSchema,
    workspace: z.string().trim().min(1).max(4096),
    model: z.string().trim().min(1).max(200).nullable().default(null),
    locale: z.enum(['en', 'pt-BR']),
  })
  .strict();

export type OpenConversationDto = z.infer<typeof openConversationSchema>;

/** One request to the assistant (plan 38, S-04): what is asked, and the text in the editor now. */
export const builderTurnSchema = z
  .object({
    prompt: z.string().trim().min(1).max(BUILDER_PROMPT_MAX),
    yaml: z.string().max(WORKFLOW_TEXT_MAX),
  })
  .strict();

export type BuilderTurnDto = z.infer<typeof builderTurnSchema>;
