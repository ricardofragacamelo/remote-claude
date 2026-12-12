import { QueryAuditTrailUseCase, RecordAuditEventUseCase } from '@application/audit';
import {
  AnswerAsWorkflowUseCase,
  HandOverToHumanUseCase,
  ApplyPermissionModeUseCase,
  ChangePermissionRuleExpiryUseCase,
  DescribePermissionUseCase,
  EndSessionPermissionsUseCase,
  ExtendPermissionUseCase,
  GrantPermissionRuleUseCase,
  DescribePermissionRuleUseCase,
  ListPermissionRulesUseCase,
  ListRuleHistoryUseCase,
  ListRuleInvocationsUseCase,
  PermissionAutoAnswer,
  SessionApprovalPolicy,
  PermissionDeadlines,
  PermissionRegistry,
  PermissionRuleBook,
  PermissionSettlement,
  RequestPermissionUseCase,
  ResolvePermissionUseCase,
  RestorePermissionRulesUseCase,
  RevokePermissionRuleUseCase,
  RevokePermissionRulesUseCase,
  SummarizePermissionRulesUseCase,
} from '@application/permission';
import type { PermissionSettings } from '@application/permission';
import { UserId } from '@domain/auth';
import type { CanonicalTool } from '@domain/engine';
import type { PermissionMode, SessionApproval } from '@domain/session';
import { SessionId } from '@domain/session';
import { FixedClock } from '../fakes/fixed-clock';
import { InMemoryAuditEventReader } from '../fakes/in-memory-audit-event.reader';
import { InMemoryAuditTrailReader } from '../fakes/in-memory-audit-trail.reader';
import { InMemoryPermissionRequestRepository } from '../fakes/in-memory-permission-request.repository';
import { InMemoryPermissionRuleRepository } from '../fakes/in-memory-permission-rule.repository';
import { RecordingAuditEvents } from '../fakes/recording-audit-events';
import { ManualScheduler } from '../fakes/manual-scheduler';
import { RecordingPermissionBroadcaster } from '../fakes/recording-permission-broadcaster';
import { RecordingPermissionEvents } from '../fakes/recording-permission-events';
import { SequentialIds } from '../fakes/sequential-ids';
import { StubRuleFolderResolver } from '../fakes/stub-rule-folder-resolver';
import { FakeQuestionResponder, RecordingModeSetter } from '../fakes/fake-question-responder';
import { SESSION_ID } from './session.builder';
import { claudeClassifiers, claudeTool } from './tool.builder';

/** How many days of the trail the harness's usage reads cover — matches `TEST_PERMISSION_SETTINGS`' scale. */
const TEST_RETENTION_DAYS = 90;

/**
 * The numbers a test runs with.
 *
 * Every scenario fixes the values it uses, or it stops being deterministic — the plan says so
 * explicitly ([D-09](../../../../docs/plans/01-live-session/decisions.md)). These are small enough
 * to reason about in a single expression: a deadline of one second and an extension of two, so an
 * extension always moves a fresh deadline and the difference is visible in an assertion.
 */
export const TEST_PERMISSION_SETTINGS: PermissionSettings = {
  timeoutMs: 1_000,
  questionTimeoutMs: 10_000,
  claimTimeoutMs: 2_000,
  extensionMs: 2_000,
  maxExtensions: 2,
  ruleLifetimeMs: 60_000,
  ruleDefaultLifetimeMs: 3_600_000,
  ruleMaxLifetimeMs: 86_400_000,
  ruleDenyDefaultLifetimeMs: 7_200_000,
  ruleDenyMaxLifetimeMs: 172_800_000,
  ruleRestoreWindowMs: 600_000,
};

/** The whole permission stack, with every edge replaced by something a test can read. */
export interface PermissionHarness {
  readonly registry: PermissionRegistry;
  readonly requests: InMemoryPermissionRequestRepository;
  readonly rules: InMemoryPermissionRuleRepository;
  readonly trail: RecordingAuditEvents;
  readonly ruleBook: PermissionRuleBook;

  /** Failures the rule book reported instead of letting them decide anything. */
  readonly lookupFailures: readonly unknown[];

  readonly broadcaster: RecordingPermissionBroadcaster;
  readonly events: RecordingPermissionEvents;
  readonly scheduler: ManualScheduler;
  readonly clock: FixedClock;
  readonly ids: SequentialIds;
  readonly settlement: PermissionSettlement;
  readonly deadlines: PermissionDeadlines;

  /** Failures a deadline reported instead of letting escape as an unhandled rejection. */
  readonly deadlineFailures: readonly unknown[];
  readonly autoAnswer: PermissionAutoAnswer;
  readonly request: RequestPermissionUseCase;
  readonly applyMode: ApplyPermissionModeUseCase;
  readonly resolve: ResolvePermissionUseCase;
  readonly extend: ExtendPermissionUseCase;
  readonly endSession: EndSessionPermissionsUseCase;
  readonly describe: DescribePermissionUseCase;
  readonly grant: GrantPermissionRuleUseCase;
  readonly revoke: RevokePermissionRuleUseCase;
  readonly revokeBatch: RevokePermissionRulesUseCase;
  readonly restore: RestorePermissionRulesUseCase;
  readonly changeExpiry: ChangePermissionRuleExpiryUseCase;
  readonly list: ListPermissionRulesUseCase;
  readonly describeRule: DescribePermissionRuleUseCase;
  readonly summarize: SummarizePermissionRulesUseCase;
  readonly ruleInvocations: ListRuleInvocationsUseCase;
  readonly ruleHistory: ListRuleHistoryUseCase;
  readonly folders: StubRuleFolderResolver;
  readonly trailReader: InMemoryAuditTrailReader;
  readonly eventReader: InMemoryAuditEventReader;
  /** The workflow that may take a question or a plan (plan 35) — takes nothing until told. */
  readonly responder: FakeQuestionResponder;
  /** Failures of the responder, reported instead of leaving a question unasked (S-13). */
  readonly claimFailures: readonly unknown[];
  /** Recommendations dropped for not fitting their request (S-30). */
  readonly droppedRecommendations: readonly string[];
  readonly handOver: HandOverToHumanUseCase;
  readonly answerAsWorkflow: AnswerAsWorkflowUseCase;
  readonly modes: RecordingModeSetter;
}

/** The session most permission tests ask about. */
export const PERMISSION_SESSION = SessionId.create(SESSION_ID);

/** The person most permission tests are. */
export const PERMISSION_OWNER = UserId.create('auth|owner');

/** The workspace root most permission tests run in. */
export const PERMISSION_PROJECT = '/srv/projects/app';

/** The instant the harness starts at. */
export const PERMISSION_NOW = new Date('2026-09-19T12:00:00.000Z');

/**
 * The permission module, wired by hand.
 *
 * One builder rather than eleven `new` calls per spec: the wiring is the same every time, and a
 * spec that assembled its own would be a spec that quietly diverges from the container the
 * product actually runs.
 */
export function aPermissionModule(
  settings: PermissionSettings = TEST_PERMISSION_SETTINGS,
  options: { readonly workflows?: boolean } = {},
): PermissionHarness {
  const registry = new PermissionRegistry();
  const requests = new InMemoryPermissionRequestRepository();
  const broadcaster = new RecordingPermissionBroadcaster();
  const events = new RecordingPermissionEvents();
  const scheduler = new ManualScheduler();
  const clock = new FixedClock(PERMISSION_NOW);
  const ids = new SequentialIds();
  const rules = new InMemoryPermissionRuleRepository();
  const trail = new RecordingAuditEvents();
  const lookupFailures: unknown[] = [];
  const ruleBook = new PermissionRuleBook(registry, rules, (error) => {
    lookupFailures.push(error);
  });
  const recordEvent = new RecordAuditEventUseCase(trail, ids);
  const folders = new StubRuleFolderResolver();
  const trailReader = new InMemoryAuditTrailReader();
  const eventReader = new InMemoryAuditEventReader();
  const grant = new GrantPermissionRuleUseCase(rules, recordEvent, ids, clock, settings, folders);
  const revokeBatch = new RevokePermissionRulesUseCase(rules, recordEvent, ids, clock);

  const settlement = new PermissionSettlement(
    registry,
    requests,
    broadcaster,
    events,
    ids,
    settings,
  );
  const autoAnswer = new PermissionAutoAnswer(ruleBook, settlement);
  const deadlineFailures: unknown[] = [];
  const deadlines = new PermissionDeadlines(registry, settlement, scheduler, clock, (error) => {
    deadlineFailures.push(error);
  });
  const responder = new FakeQuestionResponder();
  const claimFailures: unknown[] = [];
  const droppedRecommendations: string[] = [];
  const handOver = new HandOverToHumanUseCase(
    registry,
    requests,
    deadlines,
    broadcaster,
    events,
    clock,
    settings,
    (requestId: string) => {
      droppedRecommendations.push(requestId);
    },
  );
  const modes = new RecordingModeSetter();

  return {
    registry,
    requests,
    rules,
    trail,
    ruleBook,
    lookupFailures,
    broadcaster,
    events,
    scheduler,
    clock,
    ids,
    settlement,
    deadlines,
    deadlineFailures,
    autoAnswer,
    request: new RequestPermissionUseCase(
      registry,
      requests,
      autoAnswer,
      deadlines,
      broadcaster,
      events,
      clock,
      settings,
      new SessionApprovalPolicy(settlement),
      // A workflow that may take a question (plan 35) only where a spec asks for one: the wait for it
      // arms a timer of its own, which the other specs' deadlines would have to count.
      options.workflows === true
        ? {
            responder,
            handOver,
            settlement,
            scheduler,
            report: (error) => {
              claimFailures.push(error);
            },
          }
        : null,
    ),
    applyMode: new ApplyPermissionModeUseCase(registry, autoAnswer, clock),
    resolve: new ResolvePermissionUseCase(registry, settlement, grant, clock),
    extend: new ExtendPermissionUseCase(
      registry,
      requests,
      deadlines,
      broadcaster,
      clock,
      settings,
    ),
    endSession: new EndSessionPermissionsUseCase(registry, settlement, clock),
    describe: new DescribePermissionUseCase(registry, settings),
    grant,
    revokeBatch,
    revoke: new RevokePermissionRuleUseCase(revokeBatch),
    restore: new RestorePermissionRulesUseCase(rules, grant, clock, settings),
    changeExpiry: new ChangePermissionRuleExpiryUseCase(rules, recordEvent, clock, settings),
    list: new ListPermissionRulesUseCase(
      rules,
      clock,
      trailReader,
      folders,
      TEST_RETENTION_DAYS,
      settings,
    ),
    describeRule: new DescribePermissionRuleUseCase(
      rules,
      clock,
      folders,
      trailReader,
      TEST_RETENTION_DAYS,
      settings,
    ),
    summarize: new SummarizePermissionRulesUseCase(rules, clock),
    ruleInvocations: new ListRuleInvocationsUseCase(
      rules,
      new QueryAuditTrailUseCase(trailReader, claudeClassifiers()),
    ),
    ruleHistory: new ListRuleHistoryUseCase(rules, eventReader),
    folders,
    trailReader,
    eventReader,
    responder,
    claimFailures,
    droppedRecommendations,
    handOver,
    answerAsWorkflow: new AnswerAsWorkflowUseCase(registry, settlement, handOver, clock, modes),
    modes,
  };
}

/** What a test may say of a question; everything else is defaulted. */
interface QuestionOverrides {
  requestId?: string;
  toolName?: string;
  input?: Record<string, unknown>;
  toolUseId?: string | null;
  userId?: UserId;
  sessionId?: SessionId;
  projectPath?: string | null;
  permissionMode?: PermissionMode;
  /** The call as the core reads it, for a kind Claude's classifier never builds — Claude's by default. */
  tool?: CanonicalTool;
  /** What the session approved in advance (plan 32, B-27) — nothing, and a person to ask, by default. */
  approval?: SessionApproval;
}

/** The call a question is about, as the engine names it and as the core reads it (plan 28, B-16). */
function callOf(overrides: QuestionOverrides) {
  const projectPath =
    overrides.projectPath === undefined ? PERMISSION_PROJECT : overrides.projectPath;
  const toolName = overrides.toolName ?? 'Bash';
  const input = overrides.input ?? { command: 'rm -rf build/' };

  const tool = overrides.tool ?? claudeTool(toolName, input, projectPath ?? '');

  return { projectPath, toolName, input, tool };
}

/** One question, with everything a test does not care about defaulted. */
export function aPermissionQuestion(overrides: QuestionOverrides = {}) {
  return {
    requestId: overrides.requestId ?? 'request-1',
    sessionId: overrides.sessionId ?? PERMISSION_SESSION,
    userId: overrides.userId ?? PERMISSION_OWNER,
    permissionMode: overrides.permissionMode ?? 'ask',
    toolUseId: overrides.toolUseId === undefined ? 'toolu-1' : overrides.toolUseId,
    ...callOf(overrides),
    ...(overrides.approval === undefined ? {} : { approval: overrides.approval }),
  };
}
