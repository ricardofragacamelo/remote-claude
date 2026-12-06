import { json, Router } from 'express';
import type { Request, Response } from 'express';
import type { INestApplication } from '@nestjs/common';

import { OpenDecisionUseCase } from '@application/decision';
import { UserId } from '@domain/auth';
import { DecisionInvalidError } from '@domain/decision';
import type { DecisionOpening } from '@domain/decision';
import { LOGGER, type Logger } from '@shared/logging/logger';

/** Where the suite opens a decision — on the scripted entry point only. */
export const DECISIONS_DOOR_PATH = '/e2e/decisions';

/** What the suite sends: an opening as the workflow will make it, the deadline as an instant. */
type OpeningBody = Omit<DecisionOpening, 'deadline' | 'userId'> & {
  readonly userId: unknown;
  readonly deadline?: string | null;
};

/**
 * The opener of decisions of plan 31's end-to-end suite (B-20, B-21, D-35), served beside the product
 * by the scripted entry point.
 *
 * No workflow opens a decision yet — plan 32 will —, and the box has to be proved by the door a person
 * uses. So the suite opens them here, through `OpenDecisionUseCase`: the very door the workflow comes
 * in by, with its rules, its idempotency and its `decision.opened` on the bus — never a row written by
 * hand. Both ends reach it: the browser's specs directly, the app through the web of the stack, since
 * the emulator never reaches the database.
 *
 * - `POST /` — an opening, with the `userId` it is for — `201` with the decision as the box shows it;
 *   `400` with the rules it broke when the domain refuses it.
 *
 * Only `scripted-main.ts` mounts it: the product's entry point has no way to open a decision from
 * outside.
 */
export function decisionsDoor(app: INestApplication): Router {
  const router = Router();
  const open = app.get(OpenDecisionUseCase);
  const logger = app.get<Logger>(LOGGER);

  router.use(json());

  router.post('/', async (request: Request, response: Response) => {
    const body = request.body as OpeningBody;
    if (typeof body.userId !== 'string' || body.userId.length === 0) {
      response.status(400).json({ problem: 'userId' });
      return;
    }
    try {
      const view = await open.execute(openingOf(body, body.userId));
      logger.debug(
        { op: 'e2e.decisionOpened', layer: 'adapter', decisionId: view.id },
        'e2e door opened a decision',
      );
      response.status(201).json(view);
    } catch (error: unknown) {
      if (error instanceof DecisionInvalidError) {
        response.status(400).json({ problems: error.problems });
        return;
      }
      throw error;
    }
  });

  return router;
}

/** The opening the domain takes, out of what the suite sent: absent fields are empty. */
function openingOf(body: OpeningBody, userId: string): DecisionOpening {
  return {
    ...body,
    userId: UserId.create(userId),
    source: body.source ?? 'explicit',
    sourceRef: body.sourceRef ?? null,
    context: body.context ?? null,
    evidence: body.evidence ?? [],
    blocks: body.blocks ?? null,
    onDeadline: body.onDeadline ?? null,
    deadline: typeof body.deadline === 'string' ? new Date(body.deadline) : null,
  };
}
