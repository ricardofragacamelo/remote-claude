import { RecordAuditEventUseCase } from '@application/audit';
import {
  AnswerDecisionBatchUseCase,
  AnswerDecisionUseCase,
  CloseDecisionUseCase,
  ExpireDecisionsUseCase,
  FollowDecisionsUseCase,
  MarkDecisionSeenUseCase,
  OpenDecisionUseCase,
  ProjectPermissionsUseCase,
  PurgeDecisionsUseCase,
  ReadDecisionsUseCase,
  RemindDecisionsUseCase,
} from '@application/decision';
import type { DecisionAnswerer } from '@application/decision';
import { DECISION_NOW, DECISION_OWNER } from '../../../support/builders/decision.builder';
import { FakePendingPermissions } from '../../../support/fakes/fake-pending-permissions';
import { FixedClock } from '../../../support/fakes/fixed-clock';
import { InMemoryDecisionRepository } from '../../../support/fakes/in-memory-decision.repository';
import { RecordingAuditEvents } from '../../../support/fakes/recording-audit-events';
import { RecordingDecisionEvents } from '../../../support/fakes/recording-decision-events';
import { SequentialIds } from '../../../support/fakes/sequential-ids';

/** The reminder steps a test runs with: 30 min, 2 h, 8 h. */
export const TEST_REMINDER_STEPS = [1_800_000, 7_200_000, 28_800_000];

/** A browser of the owner, answering from an address. */
export const FROM_WEB: DecisionAnswerer = {
  userId: DECISION_OWNER,
  from: 'web',
  deviceId: null,
  address: '10.0.0.7',
};

/** The use cases of the box over fakes — the wiring of the module, once. */
export function aDecisionBox() {
  const decisions = new InMemoryDecisionRepository();
  const events = new RecordingDecisionEvents();
  const pending = new FakePendingPermissions();
  const trail = new RecordingAuditEvents();
  const ids = new SequentialIds('01J0DEC00000000000000');
  const clock = new FixedClock(DECISION_NOW);
  const answer = new AnswerDecisionUseCase(
    decisions,
    pending,
    events,
    new RecordAuditEventUseCase(trail, new SequentialIds()),
    clock,
  );

  return {
    decisions,
    events,
    pending,
    trail,
    clock,
    open: new OpenDecisionUseCase(decisions, events, ids, clock),
    close: new CloseDecisionUseCase(events, decisions, clock),
    answer,
    batch: new AnswerDecisionBatchUseCase(answer, decisions),
    read: new ReadDecisionsUseCase(decisions, pending),
    seen: new MarkDecisionSeenUseCase(decisions, clock),
    expire: new ExpireDecisionsUseCase(decisions, events, clock),
    remind: new RemindDecisionsUseCase(decisions, events, clock, TEST_REMINDER_STEPS),
    purge: new PurgeDecisionsUseCase(decisions, clock),
    follow: new FollowDecisionsUseCase(new SequentialIds('01J0FOL00000000000000')),
    project: new ProjectPermissionsUseCase(events),
  };
}
