import { describe, expect, it } from 'vitest';

import {
  FRAME_TYPES,
  isWorkflowActivationListPayload,
  isWorkflowDryRunPending,
  isWorkflowDryRunStep,
  isWorkflowScopePayload,
  isWorkflowScopeRequest,
  isWorkflowStepStat,
  isWorkflowStepStatsPayload,
  isWorkflowTestCaseDetailPayload,
  isWorkflowTestCaseListPayload,
  isWorkflowTestCaseRunPayload,
  PROTOCOL_VERSION,
  isWorkspaceFilesChangedPayload,
  isWorkspaceFilesChangedPayloadChangesItem,
  isWorkspaceWatchPayload,
  isWorkspaceWatchStoppedPayload,
  isWorkspaceWatchingPayload,
  isConnectionAuthenticateFrame,
  isDeviceRegisterPayload,
  isDecision,
  isDecisionQuestion,
  isSessionStartedPayload,
  isWorkflowRunImportPreviewPayload,
  isWorkflowRunImportPackage,
  isWorkflowRunImportWarning,
  isWorkflowRunImportResultPayload,
  isWorkflowRunImportResultPayloadResultsItem,
  isWorkflowItemUpdatedPayload,
  isWorkflowRunImportedPayload,
  DEVICE_REGISTER_PAYLOAD_LIMITS,
  isConnectionReadyFrame,
  isDiagLogsAppendedPayload,
  isDiagLogsFollowPayload,
  isDiagLogsFollowingPayload,
  isDiagLogsResetPayload,
  isDiagLogsUnfollowPayload,
  isDiagnosticsCapabilitiesPayload,
  isDiagnosticsHealthReportPayload,
  isDiagnosticsLogPagePayload,
  isEnvelope,
  isErrorPayload,
  isLogEntry,
  isPermissionExtendPayload,
  isPermissionHandedOverPayload,
  isPermissionRecommendation,
  isPermissionResolvedPayload,
  isWorkflowAnswerer,
  isWorkflowAction,
  isWorkflowActionCatalog,
  isWorkflowCheck,
  isWorkflowDryRun,
  isWorkflowDryRunRequest,
  isWorkflowBuilderBind,
  isMailStatusPayload,
  isWebhookAllowlistEntry,
  isWebhookAllowlistPayload,
  isWorkflowDefinitionChangedPayload,
  isWorkflowSchedule,
  isWorkflowScheduleMiss,
  WEBHOOK_ALLOWLIST_ENTRY_LIMITS,
  WORKFLOW_SCHEDULE_LIMITS,
  isWorkflowBuilderChangedPayload,
  isWorkflowBuilderConversation,
  isWorkflowBuilderFinding,
  isWorkflowBuilderOpen,
  isWorkflowBuilderTurn,
  isWorkflowBuilderTurnRequest,
  isWorkflowBuilderWatchPayload,
  isWorkflowBuilderWatchingPayload,
  isWorkflowGraph,
  isWorkflowGraphNode,
  isWorkflowGraphNote,
  isWorkflowPattern,
  isWorkflowPatternCatalog,
  isWorkflowIssue,
  isWorkflowIssueFix,
  isWorkflowRunGraph,
  isPermissionRequestedFrame,
  isPermissionResolvePayload,
  isMessageCompletedPayload,
  isMessageCompletedPayloadInjected,
  isMessageDeltaPayload,
  isNoticeSubject,
  isPromptDequeuedPayload,
  isPromptQueuedPayload,
  isSessionCancelQueuedPromptPayload,
  isSessionCompactedPayload,
  isSessionNoticePayload,
  isSessionPromptPayload,
  isSessionPromptPayloadAttachmentsItem,
  isSessionPromptPayloadAttachmentsItemRange,
  isSessionRejectChangePayload,
  isSessionRewindFilesPayload,
  isSessionStartPayload,
  isToolCompletedPayload,
  isToolCompletedPayloadAttachmentsItem,
  isToolStartedPayload,
  isTurnCompletedPayload,
  isTerminalOpenPayload,
  isTerminalResizePayload,
  isTerminalInputPayload,
  isTranscriptAppendedPayload,
  isTranscriptFollowPayload,
  isTranscriptFollowingPayload,
  isTranscriptResetPayload,
  isTranscriptToolResultPayload,
  isTranscriptUnfollowPayload,
  isMessageCompletedPayloadContentItem,
  SESSION_NOTICE_PAYLOAD_LIMITS,
  SESSION_PROMPT_PAYLOAD_ATTACHMENTS_ITEM_LIMITS,
  SESSION_PROMPT_PAYLOAD_LIMITS,
  TERMINAL_OPEN_PAYLOAD_LIMITS,
} from '../../packages/contracts/src/index.js';

/**
 * The generated guards, exercised as a client would.
 *
 * The rule they exist to hold up: a frame carrying a field this build has never heard of is
 * **accepted**. Rejecting it would make every added field a breaking change for an app already
 * published to a store (docs/architecture/shared/05-websocket-protocol.md).
 */

/** @param {Record<string, unknown>} overrides */
function authenticateFrame(overrides = {}) {
  return {
    v: 1,
    id: '01JABCDEF0123456789ABCDEFG',
    kind: 'command',
    type: 'connection.authenticate',
    ts: '2026-09-13T12:00:00.000Z',
    traceId: '9f2c1e5a-0000-4000-8000-000000000000',
    payload: {
      token: 'a.b.c',
      locale: 'pt-BR',
      client: { kind: 'web', version: '0.1.0' },
    },
    ...overrides,
  };
}

/**
 * A copy of `frame` without one field, for the "required field missing" cases.
 *
 * @param {Record<string, unknown>} frame
 * @param {string} field
 * @returns {Record<string, unknown>}
 */
function without(frame, field) {
  return Object.fromEntries(Object.entries(frame).filter(([name]) => name !== field));
}

/**
 * The canonical fields of a shell call, as the backend emits them (plan 28, B-15).
 *
 * @param {string} command
 */
function shellCall(command) {
  return {
    kind: 'shell',
    label: { messageKey: 'sessions.tool.shell', params: { command } },
    subject: { command },
    changes: [],
    origin: { engine: 'claude', native: 'Bash' },
    rawInput: { command },
  };
}

describe('the generated protocol surface', () => {
  it('pins the version the envelope requires', () => {
    expect(PROTOCOL_VERSION).toBe(2);
  });

  it('lists every frame type of the contract', () => {
    expect([...FRAME_TYPES].sort()).toEqual([
      'audit.appended',
      'audit.follow',
      'audit.following',
      'audit.reset',
      'audit.unfollow',
      'command.accepted',
      'connection.authenticate',
      'connection.ready',
      'connection.reauthenticate',
      'decision.answered',
      'decision.follow',
      'decision.following',
      'decision.opened',
      'decision.superseded',
      'decision.unfollow',
      'diag.logs.appended',
      'diag.logs.follow',
      'diag.logs.following',
      'diag.logs.reset',
      'diag.logs.unfollow',
      'diag.ping',
      'diag.pong',
      'error',
      'message.completed',
      'message.delta',
      'permission.extend',
      'permission.extended',
      'permission.handedOver',
      'permission.requested',
      'permission.resolve',
      'permission.resolved',
      'prompt.dequeued',
      'prompt.queued',
      'session.attach',
      'session.attached',
      'session.cancelQueuedPrompt',
      'session.close',
      'session.closed',
      'session.commandsChanged',
      'session.compact',
      'session.compacted',
      'session.detach',
      'session.interrupt',
      'session.mcpStatusChanged',
      'session.notice',
      'session.prompt',
      'session.reconnectMcpServer',
      'session.rejectChange',
      'session.restoreChange',
      'session.rewindFiles',
      'session.rewound',
      'session.setLocale',
      'session.setModel',
      'session.setPermissionMode',
      'session.start',
      'session.started',
      'session.statusChanged',
      'session.tasksChanged',
      'session.toggleMcpServer',
      'terminal.attach',
      'terminal.attached',
      'terminal.close',
      'terminal.detach',
      'terminal.detached',
      'terminal.exited',
      'terminal.input',
      'terminal.open',
      'terminal.opened',
      'terminal.output',
      'terminal.resize',
      'terminal.titleChanged',
      'tool.completed',
      'tool.progress',
      'tool.started',
      'transcript.appended',
      'transcript.follow',
      'transcript.following',
      'transcript.reset',
      'transcript.unfollow',
      'turn.completed',
      'workflow.definitionChanged',
      'workflow.errorRaised',
      'workflow.itemUpdated',
      'workflow.remediationApplied',
      'workflow.runImported',
      'workflow.runUpdated',
      'workflow.stepUpdated',
      'workflow.unwatch',
      'workflow.watch',
      'workflow.watching',
      'workflowBuilder.changed',
      'workflowBuilder.unwatch',
      'workflowBuilder.watch',
      'workflowBuilder.watching',
      'workspace.filesChanged',
      'workspace.unwatch',
      'workspace.watch',
      'workspace.watchStopped',
      'workspace.watching',
    ]);
  });

  /** S-86 — the bootstrap's name is gone, not deprecated alongside the new one. */
  it('no longer carries the name the bootstrap used', () => {
    expect(FRAME_TYPES).not.toContain('session.ping');
    expect(FRAME_TYPES).not.toContain('session.pong');
  });

  /** Plan 04, S-45 — the undo is a command and its outcome an event, in the one contract. */
  it('carries the undo: session.rewindFiles and session.rewound', () => {
    expect(FRAME_TYPES).toContain('session.rewindFiles');
    expect(FRAME_TYPES).toContain('session.rewound');
  });

  /** Plan 07, S-01 — the stream of a folder's changes, as one contract for the three ends. */
  it('carries the watch of a folder: two commands, an ack and two events', () => {
    for (const type of [
      'workspace.watch',
      'workspace.unwatch',
      'workspace.watching',
      'workspace.filesChanged',
      'workspace.watchStopped',
    ]) {
      expect(FRAME_TYPES).toContain(type);
    }
  });

  /** S-01 — the command the web client has been sending since the walking skeleton. */
  it('carries session.detach, the debt the bootstrap left open', () => {
    expect(FRAME_TYPES).toContain('session.detach');
  });
});

describe('isEnvelope', () => {
  it('accepts a well-formed frame', () => {
    expect(isEnvelope(authenticateFrame())).toBe(true);
  });

  it('accepts a frame carrying a field it has never heard of', () => {
    expect(isEnvelope(authenticateFrame({ tenantId: 'added-in-a-later-release' }))).toBe(true);
  });

  it('accepts a frame with no optional fields at all', () => {
    expect(isEnvelope({ v: 1, id: 'x', kind: 'ack', type: 'connection.ready', ts: 'now' })).toBe(
      true,
    );
  });

  it('rejects a frame missing a required field', () => {
    expect(isEnvelope(without(authenticateFrame(), 'id'))).toBe(false);
  });

  it('rejects a frame whose required field has the wrong type', () => {
    expect(isEnvelope(authenticateFrame({ ts: 1_757_764_800_000 }))).toBe(false);
  });

  it('rejects a version that is no version at all — the server says which it speaks', () => {
    expect(isEnvelope(authenticateFrame({ v: 0 }))).toBe(false);
    expect(isEnvelope(authenticateFrame({ v: '2' }))).toBe(false);
  });

  it('takes the version before the current one, for the window of plan 28, D-08', () => {
    expect(isEnvelope(authenticateFrame({ v: 1 }))).toBe(true);
    expect(isEnvelope(authenticateFrame({ v: 2 }))).toBe(true);
  });

  it('rejects what is not an object at all', () => {
    for (const value of [null, undefined, 'frame', 42, []]) {
      expect(isEnvelope(value)).toBe(false);
    }
  });
});

describe('isConnectionAuthenticateFrame', () => {
  it('accepts the handshake command', () => {
    expect(isConnectionAuthenticateFrame(authenticateFrame())).toBe(true);
  });

  it('accepts a locale this build has never seen — the enum is not closed at runtime', () => {
    const frame = authenticateFrame();
    const payload = { ...frame.payload, locale: 'ja-JP' };

    expect(isConnectionAuthenticateFrame({ ...frame, payload })).toBe(true);
  });

  it('accepts an unknown field inside the payload too', () => {
    const frame = authenticateFrame();
    const payload = { ...frame.payload, deviceId: 'added-later' };

    expect(isConnectionAuthenticateFrame({ ...frame, payload })).toBe(true);
  });

  it('rejects a payload missing a required field', () => {
    const frame = authenticateFrame();
    const payload = without(frame.payload, 'token');

    expect(isConnectionAuthenticateFrame({ ...frame, payload })).toBe(false);
  });

  it('rejects a payload whose nested object is missing a required field', () => {
    const frame = authenticateFrame();
    const payload = { ...frame.payload, client: { version: '0.1.0' } };

    expect(isConnectionAuthenticateFrame({ ...frame, payload })).toBe(false);
  });

  it('rejects a frame of the right kind but the wrong type', () => {
    expect(
      isConnectionAuthenticateFrame(authenticateFrame({ type: 'connection.reauthenticate' })),
    ).toBe(false);
  });

  it('rejects a frame of the right type but the wrong kind', () => {
    expect(isConnectionAuthenticateFrame(authenticateFrame({ kind: 'event' }))).toBe(false);
  });

  it('rejects a frame with no payload', () => {
    expect(isConnectionAuthenticateFrame(without(authenticateFrame(), 'payload'))).toBe(false);
  });
});

describe('isConnectionReadyFrame', () => {
  it('accepts the handshake answer, which is an ack and not an event', () => {
    expect(
      isConnectionReadyFrame({
        v: 1,
        id: '01J',
        kind: 'ack',
        type: 'connection.ready',
        ts: 'now',
        correlationId: '01I',
        payload: {
          connectionId: 'conn_1',
          serverVersion: '0.1.0',
          limits: {
            maxFrameBytes: 1_048_576,
            maxFramesPerSecond: 20,
            maxAttachedSessions: 16,
            replayBufferSize: 1_000,
          },
        },
      }),
    ).toBe(true);
  });

  it('rejects a handshake answer that does not announce every limit — plan 05, B-06', () => {
    expect(
      isConnectionReadyFrame({
        v: 1,
        id: '01J',
        kind: 'ack',
        type: 'connection.ready',
        ts: 'now',
        correlationId: '01I',
        payload: {
          connectionId: 'conn_1',
          serverVersion: '0.1.0',
          limits: { maxFrameBytes: 1_048_576, replayBufferSize: 1_000 },
        },
      }),
    ).toBe(false);
  });

  it('rejects it when the nested limits are missing', () => {
    expect(
      isConnectionReadyFrame({
        v: 1,
        id: '01J',
        kind: 'ack',
        type: 'connection.ready',
        ts: 'now',
        payload: { connectionId: 'conn_1', serverVersion: '0.1.0' },
      }),
    ).toBe(false);
  });
});

describe('isErrorPayload', () => {
  it('accepts an error carrying code, messageKey and traceId', () => {
    expect(
      isErrorPayload({
        code: 'UNAUTHENTICATED',
        messageKey: 'auth.error.unauthenticated',
        traceId: '9f2c1e5a',
      }),
    ).toBe(true);
  });

  it('accepts the optional validation details', () => {
    expect(
      isErrorPayload({
        code: 'INVALID_INPUT',
        messageKey: 'common.error.invalidInput',
        traceId: '9f2c',
        details: [{ field: 'workspacePath', rule: 'mustBeAbsolute' }],
      }),
    ).toBe(true);
  });

  it('rejects an error with no traceId — nobody could find it in the log', () => {
    expect(isErrorPayload({ code: 'X', messageKey: 'y' })).toBe(false);
  });
});

/**
 * S-03 — `seq` is mandatory on every `event`.
 *
 * It is the envelope's own rule, declared as `x-required-when` in the schema and generated into
 * both the TypeScript guard and the Dart predicate. Replay is built on `seq`: an event without one
 * is a hole that nothing downstream can detect afterwards, so the contract charges it at the edge
 * rather than trusting whoever emits.
 */
describe('the envelope requires seq on an event, and only on an event', () => {
  /** @param {Record<string, unknown>} overrides */
  const eventFrame = (overrides = {}) => ({
    v: 1,
    id: '01J',
    kind: 'event',
    type: 'diag.pong',
    ts: 'now',
    sessionId: 'sess_1',
    seq: 7,
    ...overrides,
  });

  it('accepts an event carrying seq', () => {
    expect(isEnvelope(eventFrame())).toBe(true);
  });

  it('rejects an event with no seq', () => {
    expect(isEnvelope(without(eventFrame(), 'seq'))).toBe(false);
  });

  it('rejects an event whose seq is not a number', () => {
    expect(isEnvelope(eventFrame({ seq: '7' }))).toBe(false);
  });

  it('accepts seq zero, which is a sequence and not an absence', () => {
    expect(isEnvelope(eventFrame({ seq: 0 }))).toBe(true);
  });

  it('rejects workspace.filesChanged with no seq, like every event — plan 07, S-02', () => {
    const changed = eventFrame({
      type: 'workspace.filesChanged',
      sessionId: undefined,
      seq: 1,
      payload: { watchId: 'w1', changes: [{ path: 'a.ts', kind: 'changed' }] },
    });

    expect(isEnvelope(JSON.parse(JSON.stringify(changed)))).toBe(true);
    expect(isEnvelope(without(JSON.parse(JSON.stringify(changed)), 'seq'))).toBe(false);
  });

  it('rejects terminal.output with no seq, like every event — plan 12, S-27', () => {
    const output = eventFrame({
      type: 'terminal.output',
      sessionId: undefined,
      seq: 1,
      payload: { terminalId: 't1', data: 'ok' },
    });

    expect(isEnvelope(JSON.parse(JSON.stringify(output)))).toBe(true);
    expect(isEnvelope(without(JSON.parse(JSON.stringify(output)), 'seq'))).toBe(false);
  });

  it('asks for no seq on an ack', () => {
    expect(isEnvelope({ v: 1, id: '01J', kind: 'ack', type: 'connection.ready', ts: 'now' })).toBe(
      true,
    );
  });

  it('asks for no seq on a command, a request, a response or an error', () => {
    for (const kind of ['command', 'request', 'response', 'error']) {
      expect(isEnvelope({ v: 1, id: '01J', kind, type: 'whatever', ts: 'now' })).toBe(true);
    }
  });
});

/**
 * S-05 — `reason` is mandatory when the decision is `deny`.
 *
 * Conditional in the schema rather than validation scattered across three ends: the reason goes
 * into the audit trail and back to Claude as a message, and a rule written once per language is a
 * rule that holds in two of them.
 */
describe('isPermissionResolvePayload', () => {
  it('accepts an allow with no reason', () => {
    expect(isPermissionResolvePayload({ requestId: 'req_1', decision: 'allow' })).toBe(true);
  });

  it('accepts a deny carrying its reason', () => {
    expect(
      isPermissionResolvePayload({ requestId: 'req_1', decision: 'deny', reason: 'not this path' }),
    ).toBe(true);
  });

  it('rejects a deny with no reason', () => {
    expect(isPermissionResolvePayload({ requestId: 'req_1', decision: 'deny' })).toBe(false);
  });

  it('rejects a deny whose reason is not a string', () => {
    expect(isPermissionResolvePayload({ requestId: 'req_1', decision: 'deny', reason: 7 })).toBe(
      false,
    );
  });

  it('rejects a resolution with no requestId — idempotency has nothing to key on', () => {
    expect(isPermissionResolvePayload({ decision: 'allow' })).toBe(false);
  });

  it('accepts a scope it has never heard of, like every other enum at runtime', () => {
    expect(
      isPermissionResolvePayload({ requestId: 'req_1', decision: 'allow', scope: 'fortnight' }),
    ).toBe(true);
  });
});

/** S-87 — the extend command carries the request and nothing else. */
describe('isPermissionExtendPayload', () => {
  it('accepts an extension naming its request', () => {
    expect(isPermissionExtendPayload({ requestId: 'req_1' })).toBe(true);
  });

  it('rejects an extension with no requestId', () => {
    expect(isPermissionExtendPayload({})).toBe(false);
  });

  it('ignores an increment the client tried to choose — the number is the backend’s', () => {
    expect(isPermissionExtendPayload({ requestId: 'req_1', byMs: 600_000 })).toBe(true);
  });
});

/**
 * The one `request` that travels server to client. Its `kind` is what the whole protocol was
 * designed around, so the guard has to hold it apart from an event.
 */
describe('isPermissionRequestedFrame', () => {
  /** @param {Record<string, unknown>} overrides */
  const requested = (overrides = {}) => ({
    v: 1,
    id: '01J',
    kind: 'request',
    type: 'permission.requested',
    ts: 'now',
    sessionId: 'sess_1',
    payload: {
      requestId: 'req_1',
      toolUseId: 'toolu_1',
      ...shellCall('rm -rf build/'),
      title: 'permission.tool.shell',
      riskHint: 'destructive',
      defaultToNo: true,
      expiresAt: '2026-09-13T12:02:00.000Z',
    },
    ...overrides,
  });

  it('accepts the request as the backend sends it', () => {
    expect(isPermissionRequestedFrame(requested())).toBe(true);
  });

  it('needs no seq, because a request is not an event', () => {
    expect(isPermissionRequestedFrame(requested())).toBe(true);
  });

  it('rejects it when the deadline is missing — ours is the only timeout there is', () => {
    const frame = requested();
    expect(
      isPermissionRequestedFrame({ ...frame, payload: without(frame.payload, 'expiresAt') }),
    ).toBe(false);
  });

  it('rejects it when riskHint is missing, rather than letting the UI guess', () => {
    const frame = requested();
    expect(
      isPermissionRequestedFrame({ ...frame, payload: without(frame.payload, 'riskHint') }),
    ).toBe(false);
  });

  it('rejects the same payload sent as an event', () => {
    expect(isPermissionRequestedFrame(requested({ kind: 'event', seq: 1 }))).toBe(false);
  });
});

/**
 * Plan 07, S-01 — the payloads of the watch of a folder, as the generated guards read them.
 *
 * The client that asks to watch and the server that answers agree on the same shapes; a client
 * that never asks — the mobile app — has the types and never needs them.
 */
describe('the payloads of a watch of a folder', () => {
  it('needs the folder to watch', () => {
    expect(isWorkspaceWatchPayload({ workspacePath: '/srv/app' })).toBe(true);
    expect(isWorkspaceWatchPayload({})).toBe(false);
    expect(isWorkspaceWatchPayload({ workspacePath: 42 })).toBe(false);
  });

  it('names the subscription in the ack', () => {
    expect(isWorkspaceWatchingPayload({ watchId: 'w1', workspacePath: '/srv/app' })).toBe(true);
    expect(isWorkspaceWatchingPayload({ watchId: 'w1' })).toBe(false);
  });

  it('says each path, what happened to it and — when it can — who did it', () => {
    expect(
      isWorkspaceFilesChangedPayload({
        watchId: 'w1',
        changes: [
          { path: 'a.ts', kind: 'changed', origin: 'claude' },
          { path: 'b.ts', kind: 'deleted' },
        ],
        overflow: false,
      }),
    ).toBe(true);
    expect(isWorkspaceFilesChangedPayload({ watchId: 'w1' })).toBe(false);
    // The generator checks an array's items with their own guard, as a client reads them.
    expect(isWorkspaceFilesChangedPayloadChangesItem({ path: 'a.ts' })).toBe(false);
    expect(isWorkspaceFilesChangedPayloadChangesItem({ path: 'a.ts', kind: 'created' })).toBe(true);
  });

  it('says why a subscription ended', () => {
    expect(isWorkspaceWatchStoppedPayload({ watchId: 'w1', reason: 'folderDeleted' })).toBe(true);
    expect(isWorkspaceWatchStoppedPayload({ watchId: 'w1' })).toBe(false);
  });
});

/**
 * Plan 08, B-01 — the context of a prompt: a union by `kind`, whose obligations and bounds live in
 * the schema so that the TypeScript guard and the Dart predicates are the same rule.
 */
describe('the attachments of a prompt', () => {
  const prompt = (/** @type {unknown[]} */ attachments) => ({
    sessionId: 's',
    text: 'hi',
    attachments,
  });

  /** S-01 */
  it.each([
    ['a file', { kind: 'file', path: 'src/a.ts' }],
    ['a range of a file', { kind: 'file', path: 'src/a.ts', range: { startLine: 3, endLine: 9 } }],
    ['a folder', { kind: 'folder', path: 'src' }],
    ['an uploaded attachment', { kind: 'upload', attachmentId: 'att_1' }],
    ['text a provider holds', { kind: 'text', source: 'terminal', label: 'bash', content: '$ ls' }],
  ])('accepts %s', (_case, attachment) => {
    expect(isSessionPromptPayloadAttachmentsItem(attachment)).toBe(true);
    expect(isSessionPromptPayload(prompt([attachment]))).toBe(true);
  });

  /** S-02 */
  it('reads an attachment without a kind as the file it always was', () => {
    expect(
      isSessionPromptPayloadAttachmentsItem({ path: 'notes.md', mediaType: 'text/markdown' }),
    ).toBe(true);
    expect(isSessionPromptPayloadAttachmentsItem({ mediaType: 'text/markdown' })).toBe(false);
  });

  /** S-03 */
  it.each([
    ['a file without a path', { kind: 'file' }],
    ['a folder without a path', { kind: 'folder' }],
    ['an upload without its id', { kind: 'upload' }],
    ['text without content', { kind: 'text', source: 'terminal', label: 'bash' }],
    ['text without a source', { kind: 'text', label: 'bash', content: 'x' }],
    ['text without a label', { kind: 'text', source: 'terminal', content: 'x' }],
  ])('refuses %s', (_case, attachment) => {
    expect(isSessionPromptPayloadAttachmentsItem(attachment)).toBe(false);
  });

  /** S-04 — the floor of a line is the schema's; the order of two lines is the backend's. */
  it.each([
    ['a start at line 0', { startLine: 0, endLine: 3 }],
    ['a negative end', { startLine: 1, endLine: -2 }],
    ['a range with no end', { startLine: 1 }],
  ])('refuses %s', (_case, range) => {
    expect(isSessionPromptPayloadAttachmentsItemRange(range)).toBe(false);
  });

  /** S-05 */
  it('bounds the number of attachments, and says the bound', () => {
    const one = { kind: 'file', path: 'a' };
    const max = SESSION_PROMPT_PAYLOAD_LIMITS.attachments.maxItems;

    expect(isSessionPromptPayload(prompt(Array.from({ length: max }, () => one)))).toBe(true);
    expect(isSessionPromptPayload(prompt(Array.from({ length: max + 1 }, () => one)))).toBe(false);
  });

  /** S-06 */
  it('bounds the text a provider sends', () => {
    const max = SESSION_PROMPT_PAYLOAD_ATTACHMENTS_ITEM_LIMITS.content.maxLength;
    const text = (/** @type {number} */ length) => ({
      kind: 'text',
      source: 'terminal',
      label: 'bash',
      content: 'x'.repeat(length),
    });

    expect(isSessionPromptPayloadAttachmentsItem(text(max))).toBe(true);
    expect(isSessionPromptPayloadAttachmentsItem(text(max + 1))).toBe(false);
  });

  it('accepts a kind it has never heard of, like every enum at runtime', () => {
    expect(isSessionPromptPayloadAttachmentsItem({ kind: 'snippet', body: 'x' })).toBe(true);
  });
});

/**
 * Plan 08, B-02 — what the stream and the commands gained. Every field is optional or every type is
 * new, which is what keeps `v` at 1.
 */
describe('the stream and the commands of the panel', () => {
  /** S-07 */
  it('accepts a thinking delta, and a delta that names none, as before', () => {
    expect(isMessageDeltaPayload({ messageId: 'm', delta: 'hm', blockType: 'thinking' })).toBe(
      true,
    );
    expect(isMessageDeltaPayload({ messageId: 'm', delta: 'hi' })).toBe(true);
  });

  /** S-07 */
  it('accepts the subagent a message and a tool belong to', () => {
    expect(
      isMessageCompletedPayload({
        messageId: 'm',
        role: 'assistant',
        content: [{ type: 'thinking', thinking: 'hm' }, { type: 'redactedThinking' }],
        parentToolUseId: 'toolu_task',
      }),
    ).toBe(true);
    expect(
      isToolStartedPayload({
        toolUseId: 't',
        ...shellCall('ls'),
        parentToolUseId: 'toolu_task',
      }),
    ).toBe(true);
  });

  /** S-07 */
  it('carries compaction and the queue as events of their own', () => {
    expect(isSessionCompactedPayload({ trigger: 'auto', preTokens: 180000 })).toBe(true);
    expect(isSessionCompactedPayload({})).toBe(false);
    expect(
      isPromptQueuedPayload({ queueId: 'q', position: 1, promptedBy: 'u', preview: 'next' }),
    ).toBe(true);
    expect(isPromptQueuedPayload({ queueId: 'q', position: 1, promptedBy: 'u' })).toBe(false);
    expect(isPromptDequeuedPayload({ queueId: 'q', reason: 'cancelled' })).toBe(true);
  });

  /** S-08 */
  it('refuses a fork point without the conversation it belongs to', () => {
    expect(isSessionStartPayload({ workspacePath: '/w', forkAt: 'msg' })).toBe(false);
    expect(
      isSessionStartPayload({
        workspacePath: '/w',
        forkAt: 'msg',
        resumeFrom: { engine: 'claude', id: 'c' },
      }),
    ).toBe(true);
    expect(isSessionStartPayload({ workspacePath: '/w' })).toBe(true);
  });

  it('carries the commands of the queue and the rejection, and the effort of a start', () => {
    expect(isSessionCancelQueuedPromptPayload({ sessionId: 's', queueId: 'q' })).toBe(true);
    expect(isSessionCancelQueuedPromptPayload({ sessionId: 's' })).toBe(false);
    expect(isSessionStartPayload({ workspacePath: '/w', effort: 'low' })).toBe(true);
    expect(
      isSessionRejectChangePayload({ sessionId: 's', path: 'a.ts', hunkId: 'h1', revision: 'r' }),
    ).toBe(true);
    expect(isSessionRejectChangePayload({ sessionId: 's', path: 'a.ts', hunkId: 'h1' })).toBe(
      false,
    );
    expect(isSessionRewindFilesPayload({ sessionId: 's', promptId: 'p', paths: ['a.ts'] })).toBe(
      true,
    );
  });
});

/** Plan 22, B-01 — following a conversation, and the fields the history gained. */
describe('the live history', () => {
  const conversation = { engine: 'claude', id: '6b41b192-a41b-46c2-b8d7-000000000001' };

  it('carries the follow of a conversation: two commands, an ack and two events', () => {
    for (const type of [
      'transcript.follow',
      'transcript.unfollow',
      'transcript.following',
      'transcript.appended',
      'transcript.reset',
    ]) {
      expect(FRAME_TYPES).toContain(type);
    }
  });

  it('accepts the examples of the 05, and refuses each without a required field — S-01', () => {
    /** @type {{ guard: (value: unknown) => boolean, example: Record<string, unknown>, required: string }[]} */
    const examples = [
      {
        guard: isTranscriptFollowPayload,
        example: { conversation, afterMessageId: 'u-41' },
        required: 'conversation',
      },
      { guard: isTranscriptUnfollowPayload, example: { followId: 't_1' }, required: 'followId' },
      {
        guard: isTranscriptFollowingPayload,
        example: { followId: 't_1', conversation, activity: 'idle' },
        required: 'activity',
      },
      {
        guard: isTranscriptAppendedPayload,
        example: {
          followId: 't_1',
          conversation,
          events: [{ type: 'message.completed', payload: {} }],
          lastMessageId: 'u-44',
          activity: 'activeElsewhere',
          working: true,
        },
        required: 'working',
      },
      {
        guard: isTranscriptResetPayload,
        example: { followId: 't_1', conversation, reason: 'rewritten' },
        required: 'reason',
      },
      {
        guard: isTranscriptToolResultPayload,
        example: { text: 'ok', truncated: false, bytes: 2 },
        required: 'bytes',
      },
    ];

    for (const { guard, example, required } of examples) {
      expect(guard(example)).toBe(true);
      const without = Object.fromEntries(
        Object.entries(example).filter(([key]) => key !== required),
      );
      expect(guard(without)).toBe(false);
    }
  });

  it('accepts a follow of an empty conversation, and an update of one with nothing yet — S-01', () => {
    expect(isTranscriptFollowPayload({ conversation })).toBe(true);
    expect(
      isTranscriptAppendedPayload({
        followId: 't_1',
        conversation,
        events: [],
        activity: 'idle',
        working: false,
      }),
    ).toBe(true);
  });

  it('keeps an event without the new fields valid — S-02', () => {
    expect(isMessageCompletedPayloadContentItem({ type: 'image' })).toBe(true);
    expect(
      isMessageCompletedPayloadContentItem({
        type: 'image',
        blockId: 'u:1',
        mediaType: 'image/png',
        size: 5,
      }),
    ).toBe(true);
    expect(isToolStartedPayload({ toolUseId: 't', ...shellCall('ls') })).toBe(true);
    expect(
      isToolStartedPayload({ toolUseId: 't', ...shellCall('ls'), title: 'List', at: 'x' }),
    ).toBe(true);
    // The previous shape is not the contract any more (plan 28, B-15).
    expect(isToolStartedPayload({ toolUseId: 't', toolName: 'Bash', input: {} })).toBe(false);
    expect(isToolCompletedPayload({ toolUseId: 't', status: 'succeeded' })).toBe(true);
  });
});

/** Plan 18, B-04 — following the backend's log, as one contract for the three ends (S-132). */
describe('the live log', () => {
  const entry = {
    cursor: 'e1.42',
    time: '2026-11-28T12:00:00.000Z',
    level: 'debug',
    service: 'backend',
    module: 'session',
    op: 'ws.inbound',
    msg: 'frame received',
    traceId: '9f2c1e5a-0000-4000-8000-000000000000',
    fields: { connectionId: 'c1' },
    redacted: 1,
    truncated: false,
    unparsed: false,
  };

  it('carries the follow of the log: two commands, an ack and two events — S-132', () => {
    for (const type of [
      'diag.logs.follow',
      'diag.logs.unfollow',
      'diag.logs.following',
      'diag.logs.appended',
      'diag.logs.reset',
    ]) {
      expect(FRAME_TYPES).toContain(type);
    }
  });

  it('carries the decision box: two commands, an ack and three events — plan 31, S-04', () => {
    for (const type of [
      'decision.follow',
      'decision.unfollow',
      'decision.following',
      'decision.opened',
      'decision.answered',
      'decision.superseded',
    ]) {
      expect(FRAME_TYPES).toContain(type);
    }
  });

  it('bounds a decision: four questions of four options, never five — plan 31, S-02', () => {
    const question = (/** @type {number} */ options) => ({
      id: 'q',
      prompt: 'Which way?',
      kind: 'single',
      options: Array.from({ length: options }, (_, index) => ({
        id: `o${index}`,
        label: `Option ${index}`,
        description: null,
        consequence: null,
        needsText: false,
        prefill: null,
      })),
      allowOther: false,
      recommendation: { option: 'o0', why: 'safest', confidence: 'high' },
    });
    const decision = (/** @type {unknown[]} */ questions, title = 'Pick one') => ({
      id: '01J',
      source: 'explicit',
      sourceRef: null,
      title,
      context: null,
      questions,
      evidence: [],
      blocks: 'run',
      deadline: null,
      onDeadline: null,
      status: 'open',
      answer: [],
      answeredBy: null,
      answeredFrom: null,
      answeredByDeviceId: null,
      answeredAt: null,
      closedReason: null,
      seenAt: null,
      createdAt: '2026-12-06T10:00:00.000Z',
      session: null,
      permissionRequestId: null,
      request: null,
    });

    expect(isDecisionQuestion(question(4))).toBe(true);
    expect(isDecisionQuestion(question(5))).toBe(false);
    expect(isDecision(decision([1, 2, 3, 4].map(() => question(4))))).toBe(true);
    expect(isDecision(decision([1, 2, 3, 4, 5].map(() => question(2))))).toBe(false);
    expect(isDecision(decision([question(2)], 'x'.repeat(301)))).toBe(false);
  });

  it('carries the workflow watch: two commands, an ack and five events — plan 32, S-04', () => {
    for (const type of [
      'workflow.watch',
      'workflow.unwatch',
      'workflow.watching',
      'workflow.runUpdated',
      'workflow.stepUpdated',
      'workflow.errorRaised',
      'workflow.remediationApplied',
      'workflow.definitionChanged',
    ]) {
      expect(FRAME_TYPES).toContain(type);
    }
  });

  it('carries the batch: a seventh workflow event, and the batch fields stay optional — plan 34, S-05, S-06', () => {
    expect(FRAME_TYPES).toContain('workflow.itemUpdated');
    const item = {
      loop: 'each-batch',
      loopSeq: 2,
      index: 0,
      label: 'fase 1 e 2',
      labelOrigin: 'user',
      status: 'done',
      attempts: 0,
      visits: 1,
      startedAt: null,
      finishedAt: null,
      handoff: null,
      verification: null,
      commit: null,
    };

    expect(isWorkflowItemUpdatedPayload({ watchId: 'w1', runId: 'r1', item })).toBe(true);
    expect(isWorkflowItemUpdatedPayload({ watchId: 'w1', runId: 'r1' })).toBe(false);
  });

  it('carries the imported run: a sixth workflow event — plan 33, S-04', () => {
    expect(FRAME_TYPES).toContain('workflow.runImported');
    const summary = {
      id: 'r1',
      workflowId: null,
      workflowName: 'review',
      version: 1,
      status: 'succeeded',
      trigger: 'manual',
      startedAt: null,
      finishedAt: null,
      cost: { amount: '0', unit: 'usd', budget: null },
      position: null,
      origin: 'imported',
      sessions: 0,
      durationMs: null,
    };

    expect(isWorkflowRunImportedPayload({ watchId: 'w1', run: summary })).toBe(true);
    expect(isWorkflowRunImportedPayload({ watchId: 'w1' })).toBe(false);
  });

  it('previews a package as one relation to an existing run, never two — plan 33, S-04', () => {
    const run = {
      originRunId: 'r1',
      workflow: { name: 'review', version: 2, hash: 'sha256:abc' },
      status: 'succeeded',
      startedAt: null,
      finishedAt: null,
      counts: { steps: 3, decisions: 1, remediations: 0, errors: 0 },
      logs: 2,
      cost: { amount: '0.5', unit: 'usd', budget: null },
      bytes: 1024,
      warnings: [{ code: 'logMissing', params: { log: 'check-1' } }],
      existing: { relation: 'sameOrigin', runId: 'r9' },
    };
    const pkg = { fileName: 'a.zip', run, refused: null };

    expect(isWorkflowRunImportPreviewPayload({ packages: [pkg] })).toBe(true);
    expect(
      isWorkflowRunImportPackage({
        ...pkg,
        run: { ...run, existing: { relation: 'sameContent', runId: 7 } },
      }),
    ).toBe(false);
    expect(isWorkflowRunImportWarning({ params: {} })).toBe(false);
    expect(isWorkflowRunImportWarning({ code: 'logMissing', params: {} })).toBe(true);
    expect(isWorkflowRunImportPackage({ ...pkg, run: { ...run, existing: null } })).toBe(true);
    expect(isWorkflowRunImportPackage({ fileName: 'b.zip', run: null })).toBe(false);
    expect(
      isWorkflowRunImportResultPayload({
        results: [
          { fileName: 'a.zip', created: { runId: 'r2' }, refused: null },
          {
            fileName: 'b.zip',
            created: null,
            refused: {
              code: 'WORKFLOW_RUN_IMPORT_REJECTED',
              params: {},
              details: [{ field: 'notes.txt', rule: 'outsideLayout' }],
            },
          },
        ],
      }),
    ).toBe(true);
    expect(
      isWorkflowRunImportResultPayloadResultsItem({
        fileName: 'a.zip',
        created: { runId: 1 },
        refused: null,
      }),
    ).toBe(false);
  });

  it('carries the origin of a session — plan 32, S-04', () => {
    const started = {
      sessionId: 's1',
      workspacePath: '/w',
      model: 'm',
      permissionMode: 'ask',
      engine: 'claude',
      conversation: { engine: 'claude', id: 'c1' },
      capabilities: {
        resume: true,
        fork: 'whole',
        history: true,
        images: true,
        promptWhileBusy: true,
        questions: true,
        planApproval: true,
        taskList: true,
        subagents: true,
        thinking: true,
        slashCommands: true,
        modelSwitch: true,
        effortLevels: [],
        contextUse: true,
        mcp: true,
        compaction: true,
        cost: 'usd',
        permissionModes: ['ask'],
        structuredOutput: true,
      },
    };

    expect(isSessionStartedPayload(started)).toBe(true);
    expect(
      isSessionStartedPayload({ ...started, origin: 'workflow', workflowRunId: 'r1', item: 2 }),
    ).toBe(true);
    expect(isSessionStartedPayload({ ...started, item: -1 })).toBe(false);
    // Plan 38, S-06, S-07: the assistant's origin, and a server that does not send it.
    expect(
      isSessionStartedPayload({ ...started, origin: 'builder', workflowId: 'w1', item: null }),
    ).toBe(true);
    expect(isSessionStartedPayload({ ...started, origin: undefined, workflowId: undefined })).toBe(
      true,
    );
    expect(isSessionStartedPayload({ ...started, workflowRunId: 'r'.repeat(129) })).toBe(false);
  });

  it('carries the live trail: two commands, an ack and two events — plan 14, S-160', () => {
    for (const type of [
      'audit.follow',
      'audit.unfollow',
      'audit.following',
      'audit.appended',
      'audit.reset',
    ]) {
      expect(FRAME_TYPES).toContain(type);
    }
  });

  it('accepts the examples of the 05, and refuses each without a required field — S-132', () => {
    /** @type {{ guard: (value: unknown) => boolean, example: Record<string, unknown>, required: string }[]} */
    const examples = [
      { guard: isDiagLogsUnfollowPayload, example: { followId: 'l_1' }, required: 'followId' },
      { guard: isDiagLogsFollowingPayload, example: { followId: 'l_1' }, required: 'followId' },
      {
        guard: isDiagLogsAppendedPayload,
        example: { followId: 'l_1', entries: [entry], lastCursor: 'e1.42', gap: 3 },
        required: 'lastCursor',
      },
      {
        guard: isDiagLogsResetPayload,
        example: { followId: 'l_1', reason: 'restarted' },
        required: 'reason',
      },
      {
        guard: isDiagnosticsLogPagePayload,
        example: { entries: [entry], nextCursor: null, prevCursor: 'e1.1', lastCursor: 'e1.42' },
        required: 'lastCursor',
      },
      {
        guard: isDiagnosticsCapabilitiesPayload,
        example: { operator: false, operatorsConfigured: true },
        required: 'operatorsConfigured',
      },
    ];

    for (const { guard, example, required } of examples) {
      expect(guard(example)).toBe(true);
      const without = Object.fromEntries(
        Object.entries(example).filter(([key]) => key !== required),
      );
      expect(guard(without)).toBe(false);
    }
  });

  it('follows with no filter and no cursor, and with the filter of the page — S-132', () => {
    expect(isDiagLogsFollowPayload({})).toBe(true);
    expect(
      isDiagLogsFollowPayload({
        filter: { level: 'warn', levels: ['error'], op: 'engine.', q: 'timeout !ping' },
        afterCursor: 'e1.42',
      }),
    ).toBe(true);
  });

  it('refuses a line that lost a field every line has — S-132', () => {
    expect(isLogEntry(entry)).toBe(true);
    expect(isLogEntry(without(entry, 'redacted'))).toBe(false);
    expect(isLogEntry({ ...entry, cursor: 'x'.repeat(65) })).toBe(false);
  });

  // Forward compatibility, as for every frame: a level or a reason a later release adds is read,
  // never a refusal of the whole frame.
  it('accepts a level or a reason this build has never heard of', () => {
    expect(isDiagLogsFollowPayload({ filter: { level: 'verbose' } })).toBe(true);
    expect(isDiagLogsResetPayload({ followId: 'l_1', reason: 'rotated' })).toBe(true);
  });

  it('carries a health report whose items fail inside a successful reading — B-05', () => {
    expect(
      isDiagnosticsHealthReportPayload({
        status: 'fail',
        checkedAt: '2026-11-28T12:00:00.000Z',
        cached: false,
        items: [
          {
            id: 'database',
            category: 'database',
            status: 'fail',
            reason: 'HEALTH_DATABASE_UNREACHABLE',
            messageKey: 'diagnostics.reason.databaseUnreachable',
            params: {},
            fixKey: 'diagnostics.fix.databaseUnreachable',
            durationMs: 3000,
          },
          {
            id: 'engine:claude',
            category: 'engine',
            engine: { id: 'claude', displayName: 'Claude Code' },
            status: 'ok',
            messageKey: 'diagnostics.health.engine',
            params: { engine: 'claude' },
            durationMs: 12,
          },
        ],
      }),
    ).toBe(true);
  });
});

describe('the canonical turn (plan 28, B-29)', () => {
  it('takes a turn with no cost and no usage — an engine that reports neither (S-86)', () => {
    expect(
      isTurnCompletedPayload({ turnId: 't', outcome: 'completed', usage: {}, durationMs: 5 }),
    ).toBe(true);
  });

  it('takes the canonical counts and a cost of zero', () => {
    expect(
      isTurnCompletedPayload({
        turnId: 't',
        outcome: 'completed',
        usage: { inputTokens: 3, outputTokens: 4, cacheReadTokens: 0, webSearches: 1 },
        costUsd: '0.000000',
        durationMs: 5,
      }),
    ).toBe(true);
  });
});

/** Plan 27, F2 · B-05 — the one event every warning, retry and failure the engine says goes through. */
describe('session.notice', () => {
  const origin = { engine: 'claude', native: 'system:xyz' };
  const base = { noticeId: 'n1', kind: 'agent.info', level: 'info', origin };

  /** S-10 */
  it('accepts a notice of each kind the D-10 table canonises, and FRAME_TYPES names the event', () => {
    expect(FRAME_TYPES).toContain('session.notice');

    for (const kind of [
      'command.output',
      'agent.info',
      'agent.notification',
      'agent.stopping',
      'model.switched',
      'model.refused',
      'request.retrying',
      'usage.limited',
      'turn.failed',
      'compaction.failed',
      'auth.failed',
      'unknown',
    ]) {
      expect(isSessionNoticePayload({ ...base, kind })).toBe(true);
    }
    // Open on purpose (ADR-025): a kind this build has never heard of is still a valid notice.
    expect(isSessionNoticePayload({ ...base, kind: 'somethingNewAFutureBuildAdds' })).toBe(true);
  });

  /** S-11 */
  it('refuses a notice missing noticeId, kind, level or origin', () => {
    expect(isSessionNoticePayload(base)).toBe(true);

    for (const field of ['noticeId', 'kind', 'level', 'origin']) {
      expect(isSessionNoticePayload(without(base, field))).toBe(false);
    }
  });

  /** S-12 */
  it('accepts text at the D-13 cap, and refuses one character more', () => {
    expect(SESSION_NOTICE_PAYLOAD_LIMITS.text.maxLength).toBe(4000);
    expect(isSessionNoticePayload({ ...base, text: 'a'.repeat(4000), truncated: false })).toBe(
      true,
    );
    expect(isSessionNoticePayload({ ...base, text: 'a'.repeat(4001) })).toBe(false);
  });

  it('accepts the messageKey/params pair, the subject and a subagent notice', () => {
    expect(
      isSessionNoticePayload({
        noticeId: 'n2',
        kind: 'model.switched',
        level: 'notice',
        origin,
        messageKey: 'sessions.notice.modelSwitched',
        params: { from: 'a', to: 'b', reason: 'refusal' },
        subject: { command: '/cost' },
        parentToolUseId: 'toolu_1',
      }),
    ).toBe(true);
    expect(isNoticeSubject({ hook: 'release-notes', trigger: 'afterTool' })).toBe(true);
    expect(isNoticeSubject({})).toBe(true);
  });
});

/** Plan 27, F2 · B-06 — the fields message.completed, tool.completed, turn.completed and
 * session.compacted gained, all optional: nothing recorded before this plan stops validating. */
describe('the fields B-06 added to existing events', () => {
  /** S-13 */
  it('keeps every event valid with the new fields absent — a server older than this plan', () => {
    expect(isMessageCompletedPayload({ messageId: 'm', role: 'assistant', content: [] })).toBe(
      true,
    );
    expect(isToolCompletedPayload({ toolUseId: 't', status: 'succeeded' })).toBe(true);
    expect(
      isTurnCompletedPayload({ turnId: 't', outcome: 'completed', usage: {}, durationMs: 1 }),
    ).toBe(true);
    expect(isSessionCompactedPayload({ trigger: 'auto' })).toBe(true);
  });

  it('accepts message.completed.injected, by kind, and refuses one with no kind', () => {
    expect(isMessageCompletedPayloadInjected({ kind: 'instructions', name: 'fortune' })).toBe(true);
    expect(isMessageCompletedPayloadInjected({ kind: 'commandExpansion', name: 'greet' })).toBe(
      true,
    );
    expect(isMessageCompletedPayloadInjected({ kind: 'contextSummary' })).toBe(true);
    expect(isMessageCompletedPayloadInjected({ kind: 'other' })).toBe(true);
    expect(isMessageCompletedPayloadInjected({})).toBe(false);
  });

  /** S-15 */
  it('accepts an image attachment with no mediaType and a link with no title; refuses one with no kind', () => {
    expect(isToolCompletedPayloadAttachmentsItem({ kind: 'image', blockId: 'u-1:0' })).toBe(true);
    expect(
      isToolCompletedPayloadAttachmentsItem({
        kind: 'image',
        blockId: 'u-1:0',
        mediaType: 'image/png',
        size: 128,
      }),
    ).toBe(true);
    expect(isToolCompletedPayloadAttachmentsItem({ kind: 'link', uri: 'https://x.example' })).toBe(
      true,
    );
    expect(isToolCompletedPayloadAttachmentsItem({ kind: 'unknown', type: 'resource' })).toBe(true);
    expect(isToolCompletedPayloadAttachmentsItem({ uri: 'https://x.example' })).toBe(false);
    expect(isToolCompletedPayload({ toolUseId: 't', status: 'succeeded', attachments: [] })).toBe(
      true,
    );
  });

  it('accepts a turn a person cancelled, never confused with a failure', () => {
    expect(
      isTurnCompletedPayload({ turnId: 't', outcome: 'cancelled', usage: {}, durationMs: 1 }),
    ).toBe(true);
  });

  it('accepts a compaction with a stable id, carried live and in the history alike', () => {
    expect(isSessionCompactedPayload({ trigger: 'manual', compactionId: 'c-1' })).toBe(true);
  });
});

describe('isTerminalOpenPayload — plan 12, B-04', () => {
  const valid = { folder: '/srv/projects/app', cols: 80, rows: 24 };

  it('accepts a well-formed open, with or without a profile', () => {
    expect(isTerminalOpenPayload(valid)).toBe(true);
    expect(isTerminalOpenPayload({ ...valid, profile: 'zsh' })).toBe(true);
  });

  /** S-25 */
  it('rejects an open with no cols', () => {
    expect(isTerminalOpenPayload(without(valid, 'cols'))).toBe(false);
  });

  it('rejects a folder that is not a string', () => {
    expect(isTerminalOpenPayload({ ...valid, folder: 42 })).toBe(false);
  });

  /** S-26 */
  it('accepts cols at its floor of 2, refuses one below it', () => {
    expect(TERMINAL_OPEN_PAYLOAD_LIMITS.cols.minimum).toBe(2);
    expect(isTerminalOpenPayload({ ...valid, cols: 2 })).toBe(true);
    expect(isTerminalOpenPayload({ ...valid, cols: 1 })).toBe(false);
  });

  /** S-26 */
  it('accepts rows at its floor of 1, refuses one below it (zero)', () => {
    expect(TERMINAL_OPEN_PAYLOAD_LIMITS.rows.minimum).toBe(1);
    expect(isTerminalOpenPayload({ ...valid, rows: 1 })).toBe(true);
    expect(isTerminalOpenPayload({ ...valid, rows: 0 })).toBe(false);
  });
});

describe('isTerminalResizePayload and isTerminalInputPayload — plan 12, B-04', () => {
  it('accepts a resize within the same floor as opening', () => {
    expect(isTerminalResizePayload({ terminalId: 't1', cols: 120, rows: 30 })).toBe(true);
    expect(isTerminalResizePayload({ terminalId: 't1', cols: 1, rows: 30 })).toBe(false);
  });

  it('accepts terminal input as plain UTF-8 text, never structured content', () => {
    expect(isTerminalInputPayload({ terminalId: 't1', data: 'ls\n' })).toBe(true);
    expect(isTerminalInputPayload({ terminalId: 't1' })).toBe(false);
  });
});

describe('isDeviceRegisterPayload — plan 17, B-03', () => {
  const older = {
    installId: 'install-1',
    name: 'Pixel 8',
    platform: 'android',
    appVersion: '1.0.0',
  };

  // S-01, at the contract: the three new fields are optional, so an app built before them passes.
  it('accepts a registration with none of the three new fields — S-01', () => {
    expect(isDeviceRegisterPayload(older)).toBe(true);
  });

  // S-03: the generated guard and limits carry what the schema declares.
  it('accepts the model, the system version and the permission within their bounds — S-03', () => {
    expect(DEVICE_REGISTER_PAYLOAD_LIMITS).toEqual({
      model: { maxLength: 100 },
      osVersion: { maxLength: 50 },
    });
    expect(
      isDeviceRegisterPayload({
        ...older,
        model: 'm'.repeat(100),
        osVersion: 'v'.repeat(50),
        notificationPermission: 'notAsked',
      }),
    ).toBe(true);
  });

  it('refuses a model or a system version past its bound — S-03', () => {
    expect(isDeviceRegisterPayload({ ...older, model: 'm'.repeat(101) })).toBe(false);
    expect(isDeviceRegisterPayload({ ...older, osVersion: 'v'.repeat(51) })).toBe(false);
  });
});

describe('the answers of a workflow (plan 35)', () => {
  const handedOver = {
    requestId: 'r-1',
    reason: 'lowConfidence',
    expiresAt: '2026-12-12T10:00:00.000Z',
    recommendation: {
      answers: [{ questionId: 'q1', selected: ['pnpm'] }],
      why: 'the lockfile is pnpm',
      confidence: 'low',
    },
  };

  it('carries the hand-over, its recommendation and who wanted it — S-02', () => {
    expect(FRAME_TYPES).toContain('permission.handedOver');
    expect(isPermissionHandedOverPayload(handedOver)).toBe(true);
    expect(isPermissionRecommendation(handedOver.recommendation)).toBe(true);
    expect(
      isWorkflowAnswerer({ workflowId: 'w', workflowName: 'deps', runId: 'run', step: 'a' }),
    ).toBe(true);
  });

  it('refuses a hand-over without its reason or deadline, and a recommendation past its bounds — S-03', () => {
    expect(isPermissionHandedOverPayload({ ...handedOver, reason: undefined })).toBe(false);
    expect(isPermissionHandedOverPayload({ ...handedOver, expiresAt: undefined })).toBe(false);
    const many = Array.from({ length: 11 }, (_, i) => ({
      workflowId: `w${String(i)}`,
      workflowName: 'n',
    }));
    expect(isPermissionHandedOverPayload({ ...handedOver, conflict: many })).toBe(false);
    expect(isPermissionRecommendation({ confidence: 'high', why: 'w'.repeat(2001) })).toBe(false);
    expect(isPermissionRecommendation({ why: 'no confidence' })).toBe(false);
    expect(isWorkflowAnswerer({ workflowId: 'w' })).toBe(false);
  });

  it('keeps reading a request and a resolution with fields it does not know — S-04', () => {
    const resolved = {
      requestId: 'r-1',
      decision: 'allow',
      auto: true,
      via: 'workflow',
      answeredBy: { workflowId: 'w', workflowName: 'deps', runId: 'run', step: 'answer' },
    };
    expect(isPermissionResolvedPayload(resolved)).toBe(true);
    const older = Object.fromEntries(
      Object.entries(resolved).filter(([key]) => key !== 'answeredBy'),
    );
    expect(isPermissionResolvedPayload(older)).toBe(true);
  });

  describe('the graph of a workflow — plan 36', () => {
    const position = { x: 0, y: 0, width: 160, height: 48, source: 'auto' };
    /**
     * @param {string} id
     * @param {string} kind
     */
    const node = (id, kind) => ({
      id,
      name: id.startsWith('$') ? '' : id,
      kind,
      action: kind === 'session' ? 'session.start' : null,
      group: null,
      params: {},
      capabilities: kind === 'session' ? ['structuredOutput'] : [],
      position,
      errors: [],
      lines: kind === 'session' ? { start: 7, end: 12 } : null,
      unreachable: false,
    });
    const graph = {
      nodes: [node('$trigger', 'trigger'), node('review', 'session'), node('$end', 'end')],
      edges: [
        {
          id: '$trigger>review:next',
          from: '$trigger',
          to: 'review',
          kind: 'next',
          branch: null,
          condition: null,
          maxVisits: null,
          reason: null,
          points: [{ x: 80, y: 48 }],
        },
      ],
      groups: [{ id: 'each', children: ['review'], collapsed: false }],
      width: 400,
      height: 300,
      layoutDegraded: false,
      collapsed: false,
    };

    it('accepts a graph within its bounds, and refuses a node without id or a position that is no number — S-03', () => {
      expect(isWorkflowGraph(graph)).toBe(true);
      expect(isWorkflowGraphNode({ ...node('review', 'session'), id: undefined })).toBe(false);
      expect(
        isWorkflowGraphNode({ ...node('review', 'session'), position: { ...position, x: '10' } }),
      ).toBe(false);
      expect(isWorkflowGraph({ ...graph, nodes: undefined })).toBe(false);
    });

    it('reads the catalogue, the dry-run and the run drawn on the graph — S-04', () => {
      const field = {
        name: 'prompt',
        type: 'template',
        required: true,
        options: [],
        max: null,
        labelKey: 'workflowField.prompt.label',
        helpKey: 'workflowField.prompt.help',
      };
      expect(
        isWorkflowActionCatalog({
          actions: [
            {
              action: 'session.start',
              node: 'session',
              container: false,
              available: true,
              plan: null,
              capability: null,
              labelKey: 'workflowAction.sessionStart.label',
              helpKey: 'workflowAction.sessionStart.help',
              fields: [field],
            },
          ],
        }),
      ).toBe(true);
      const dryRun = {
        status: 'pending',
        path: [
          {
            index: 0,
            step: 'review',
            action: 'session.start',
            loop: 'each',
            item: 0,
            label: 'models',
            visit: 1,
            prompt: 'Review models',
            next: null,
            decidedBy: null,
            errors: [{ messageKey: 'workflow.dryRun.pathMissing', params: { path: 'x' } }],
          },
        ],
        pending: {
          key: 'review/0/1',
          step: 'review',
          options: [{ branch: 0, to: 'done', condition: 'steps.review.output.ok = true' }],
        },
        end: null,
        reason: null,
        edges: [],
        batches: [{ loop: 'each', labels: ['models'] }],
      };
      expect(isWorkflowDryRun(dryRun)).toBe(true);
      expect(isWorkflowDryRun({ ...dryRun, status: undefined })).toBe(false);
      expect(
        isWorkflowDryRunRequest({
          yaml: 'format: x',
          version: null,
          inputs: {},
          choices: [{ key: 'review/-/1', branch: 1 }],
          firstBranch: false,
        }),
      ).toBe(true);
      const runGraph = {
        runId: 'r1',
        workflowId: null,
        version: 2,
        versions: [1, 2],
        imported: true,
        graph,
        states: [{ node: 'review', state: 'failed', visits: 2, current: false, seqs: [1, 3] }],
        edges: [{ edge: '$trigger>review:next', count: 1 }],
        items: [{ loop: 'each', index: 0, label: 'models', status: 'failed' }],
        item: 0,
        current: null,
        errors: [{ seq: 3, node: 'review', item: 0, remediations: ['retry', 'stop'] }],
      };
      expect(isWorkflowRunGraph(runGraph)).toBe(true);
      expect(
        isWorkflowRunGraph({
          ...runGraph,
          graph: undefined,
        }),
      ).toBe(false);
    });

    it('keeps an answer of the validation without the graph valid: the graph is an addition — S-05', () => {
      const check = { valid: true, errors: [], warnings: [], outline: null };
      expect(isWorkflowCheck(check)).toBe(true);
      expect(isWorkflowCheck({ ...check, graph: null })).toBe(true);
      expect(isWorkflowCheck({ ...check, graph })).toBe(true);
      expect(isWorkflowGraph({ nodes: [] })).toBe(false);
    });
  });
});

describe('the workflow assistant — plan 38, B-03', () => {
  it('carries what a conversation opens with — S-03', () => {
    const open = { workflowId: 'w1', workspace: '/home/someone/app', model: null, locale: 'pt-BR' };
    expect(isWorkflowBuilderOpen(open)).toBe(true);
    expect(isWorkflowBuilderOpen({ ...open, model: undefined })).toBe(true);
    expect(isWorkflowBuilderOpen({ ...open, workspace: undefined })).toBe(false);
    expect(isWorkflowBuilderOpen({ ...open, workspace: 'x'.repeat(4097) })).toBe(false);
  });

  it('carries a request within its ceilings — S-04', () => {
    expect(isWorkflowBuilderTurnRequest({ prompt: 'p'.repeat(4000), yaml: '' })).toBe(true);
    expect(isWorkflowBuilderTurnRequest({ prompt: 'p'.repeat(4001), yaml: '' })).toBe(false);
    expect(isWorkflowBuilderTurnRequest({ prompt: 'p', yaml: 'y'.repeat(262145) })).toBe(false);
    expect(isWorkflowBuilderTurnRequest({ prompt: 'p' })).toBe(false);
  });

  it('carries the whole conversation: state, round, turns and proposals — S-05', () => {
    const conversation = {
      id: 'c1',
      workflowId: 'w1',
      sessionId: 's1',
      workspace: '/home/someone/app',
      model: null,
      state: 'fixing',
      round: 2,
      maxRounds: 3,
      endedReason: null,
      turns: [
        {
          id: 't1',
          prompt: 'make a review',
          at: '2026-12-14T10:00:00.000Z',
          status: 'answered',
          reply: 'Here it is.',
          proposal: {
            yaml: 'format: remote-claude/workflow@1',
            valid: false,
            errors: [
              {
                path: 'steps',
                line: 1,
                column: 1,
                messageKey: 'workflow.error.required',
                params: {},
              },
            ],
            rounds: 3,
            graph: null,
          },
          failure: null,
          sent: 4,
        },
        {
          id: 't2',
          prompt: 'again',
          at: '2026-12-14T10:01:00.000Z',
          status: 'failed',
          reply: null,
          proposal: null,
          failure: {
            code: 'WORKFLOW_BUILDER_OUTPUT_INVALID',
            messageKey: 'workflow.error.builderOutputInvalid',
            params: {},
          },
          sent: 1,
        },
      ],
    };
    expect(isWorkflowBuilderConversation(conversation)).toBe(true);
    expect(isWorkflowBuilderConversation({ ...conversation, turns: undefined })).toBe(false);
    expect(isWorkflowBuilderConversation({ ...conversation, state: undefined })).toBe(false);
  });
});

describe('the editor redesigned and the live assistant — plan 39, B-02', () => {
  const conversation = {
    id: 'c1',
    workflowId: 'w1',
    sessionId: 's1',
    workspace: '/home/someone/app',
    model: null,
    state: 'thinking',
    round: 0,
    maxRounds: 3,
    endedReason: null,
    turns: [],
  };
  const turn = {
    id: 't1',
    prompt: 'make a review',
    at: '2026-12-15T10:00:00.000Z',
    status: 'pending',
    reply: null,
    proposal: null,
    failure: null,
    sent: 1,
  };

  it('watches a conversation by its id — S-03', () => {
    expect(isWorkflowBuilderWatchPayload({ conversationId: 'c1' })).toBe(true);
    expect(isWorkflowBuilderWatchPayload({})).toBe(false);
    expect(isWorkflowBuilderWatchPayload({ conversationId: 'x'.repeat(129) })).toBe(false);
  });

  it('answers and moves with the whole conversation — S-04', () => {
    expect(isWorkflowBuilderWatchingPayload({ watchId: 'w', conversation })).toBe(true);
    expect(isWorkflowBuilderChangedPayload({ watchId: 'w', conversation })).toBe(true);
    expect(isWorkflowBuilderChangedPayload({ conversation })).toBe(false);
    expect(isWorkflowBuilderWatchingPayload({ watchId: 'w' })).toBe(false);
    for (const type of [
      'workflowBuilder.watch',
      'workflowBuilder.unwatch',
      'workflowBuilder.watching',
      'workflowBuilder.changed',
    ]) {
      expect(FRAME_TYPES).toContain(type);
    }
  });

  it('counts the prompts a turn sent — S-05', () => {
    for (const sent of [0, 1, 4]) {
      expect(isWorkflowBuilderTurn({ ...turn, sent })).toBe(true);
    }
    expect(isWorkflowBuilderTurn({ ...turn, sent: undefined })).toBe(false);
    expect(isWorkflowBuilderTurn({ ...turn, sent: -1 })).toBe(false);
  });

  it('draws a sketch, and reads a graph without the field — S-06', () => {
    const graph = {
      nodes: [],
      edges: [],
      groups: [],
      width: 0,
      height: 0,
      layoutDegraded: false,
      collapsed: false,
    };
    expect(isWorkflowGraph(graph)).toBe(true);
    expect(isWorkflowGraph({ ...graph, sketch: true })).toBe(true);
  });

  it('gives each action a starter within its ceiling — S-07', () => {
    const action = {
      action: 'notify',
      node: 'notify',
      container: false,
      available: true,
      plan: null,
      capability: null,
      labelKey: 'workflowAction.notify.label',
      helpKey: 'workflowAction.notify.help',
      fields: [],
      starter: 's'.repeat(4000),
    };
    expect(isWorkflowAction(action)).toBe(true);
    expect(isWorkflowAction({ ...action, starter: 's'.repeat(4001) })).toBe(false);
    expect(isWorkflowAction({ ...action, starter: undefined })).toBe(false);
  });

  it('carries the certain correction of a problem — S-08', () => {
    const issue = {
      path: 'steps.ask',
      line: 5,
      column: 5,
      messageKey: 'workflow.error.missingField',
      params: { field: 'title' },
    };
    expect(isWorkflowIssue(issue)).toBe(true);
    for (const fix of [
      { kind: 'addField', path: 'steps.ask', field: 'title', value: '"Decide"' },
      { kind: 'removeField', path: 'steps.ask', field: 'extra', value: null },
      { kind: 'setFormat', path: '', field: 'format', value: 'remote-claude/workflow@1' },
    ]) {
      expect(isWorkflowIssueFix(fix)).toBe(true);
      expect(isWorkflowIssue({ ...issue, fix })).toBe(true);
    }
    // The contract is open to what comes next: a kind this client does not know passes the guard,
    // and the editor offers no correction for it (S-08).
    expect(
      isWorkflowIssueFix({ kind: 'guess', path: 'steps.ask', field: 'title', value: null }),
    ).toBe(true);
    expect(isWorkflowIssueFix({ kind: 'addField', path: 'steps.ask', value: null })).toBe(false);
  });
});

describe('editing on the canvas — plan 40, B-02', () => {
  const graph = {
    nodes: [],
    edges: [],
    groups: [],
    width: 0,
    height: 0,
    layoutDegraded: false,
    collapsed: false,
  };
  const note = { id: 'n1', x: 10, y: 20, text: 'check the ceiling' };

  it('reads a graph with and without its direction and notes — S-06', () => {
    expect(isWorkflowGraph(graph)).toBe(true);
    expect(isWorkflowGraph({ ...graph, direction: 'right', notes: [note] })).toBe(true);
    expect(isWorkflowGraphNote(note)).toBe(true);
    expect(isWorkflowGraphNote({ ...note, text: 't'.repeat(2000) })).toBe(true);
    expect(isWorkflowGraphNote({ ...note, text: 't'.repeat(2001) })).toBe(false);
    expect(isWorkflowGraphNote({ ...note, text: undefined })).toBe(false);
    expect(isWorkflowGraph({ ...graph, notes: Array.from({ length: 51 }, () => note) })).toBe(
      false,
    );
  });

  it('reads a catalogue of actions with and without the fields of the top — plan 40, B-14', () => {
    const top = {
      name: 'name',
      type: 'text',
      required: true,
      options: [],
      max: null,
      capability: null,
      labelKey: 'workflowField.name.label',
      helpKey: 'workflowField.name.help',
    };
    expect(isWorkflowActionCatalog({ actions: [] })).toBe(true);
    expect(isWorkflowActionCatalog({ actions: [], top: [top] })).toBe(true);
  });

  it('refuses a pattern without its text or its title — S-07', () => {
    const pattern = {
      id: 'verify-until-green',
      category: 'agent',
      titleKey: 'workflowPattern.verifyUntilGreen.title',
      descriptionKey: 'workflowPattern.verifyUntilGreen.description',
      yaml: 'work: { action: notify, message: m }',
    };
    expect(isWorkflowPattern(pattern)).toBe(true);
    expect(isWorkflowPatternCatalog({ patterns: [pattern] })).toBe(true);
    expect(isWorkflowPattern({ ...pattern, yaml: undefined })).toBe(false);
    expect(isWorkflowPattern({ ...pattern, titleKey: undefined })).toBe(false);
    expect(isWorkflowPatternCatalog({})).toBe(false);
  });
});

describe('the assistant in each situation — plan 41, B-02', () => {
  const conversation = {
    id: 'c1',
    workflowId: 'w1',
    sessionId: 's1',
    workspace: '/home/someone/app',
    model: null,
    state: 'ready',
    round: 0,
    maxRounds: 3,
    endedReason: null,
    turns: [],
  };
  const turn = {
    id: 't1',
    prompt: 'review it',
    at: '2026-12-16T10:00:00.000Z',
    status: 'answered',
    reply: 'One risk.',
    proposal: null,
    failure: null,
    sent: 1,
  };
  const finding = { severity: 'high', step: 'each', text: 'no ceiling' };

  it('reads a conversation with and without what it is for — an older server — S-03', () => {
    expect(isWorkflowBuilderConversation(conversation)).toBe(true);
    for (const purpose of ['build', 'create', 'review', 'diagnose']) {
      expect(isWorkflowBuilderConversation({ ...conversation, purpose, runId: null })).toBe(true);
    }
    expect(isWorkflowBuilderConversation({ ...conversation, workflowId: null })).toBe(true);
    expect(isWorkflowBuilderConversation({ ...conversation, workflowId: undefined })).toBe(false);
  });

  it('reads a turn of each intent, with no finding and with twenty — S-04', () => {
    expect(isWorkflowBuilderTurn(turn)).toBe(true);
    for (const intent of ['build', 'explain', 'review', 'describe']) {
      expect(isWorkflowBuilderTurn({ ...turn, intent, focus: null, findings: [] })).toBe(true);
    }
    const many = (/** @type {number} */ count) => Array.from({ length: count }, () => finding);
    expect(isWorkflowBuilderTurn({ ...turn, findings: many(20) })).toBe(true);
    expect(isWorkflowBuilderTurn({ ...turn, findings: many(21) })).toBe(false);
    expect(isWorkflowBuilderTurn({ ...turn, attachments: ['a', 'b', 'c', 'd', 'e'] })).toBe(true);
    expect(isWorkflowBuilderTurn({ ...turn, attachments: ['a', 'b', 'c', 'd', 'e', 'f'] })).toBe(
      false,
    );
  });

  it('lets a severity it does not know through, for the client to draw as low — S-07', () => {
    expect(isWorkflowBuilderFinding(finding)).toBe(true);
    expect(isWorkflowBuilderFinding({ ...finding, step: null, severity: 'awful' })).toBe(true);
    expect(isWorkflowBuilderFinding({ ...finding, text: undefined })).toBe(false);
  });

  it('opens on a run with no folder, and is handed to a workflow — S-08', () => {
    expect(
      isWorkflowBuilderOpen({
        workflowId: null,
        workspace: null,
        locale: 'en',
        purpose: 'diagnose',
        runId: 'r1',
      }),
    ).toBe(true);
    expect(isWorkflowBuilderBind({ workflowId: 'w1' })).toBe(true);
    expect(isWorkflowBuilderBind({})).toBe(false);
  });
});

/**
 * Plan 37, B-02 — the mail, the webhook and the schedule, as the clients read them. Every field is
 * new or optional, which is what keeps `v` at 1.
 */
describe('the mail, the webhooks and the schedule — plan 37', () => {
  const entry = {
    label: 'CI',
    origin: 'https://ci.example.com',
    pathPrefix: '/hooks/',
    headers: ['Authorization'],
  };
  const miss = { at: '2026-12-18T09:00:00.000Z', reason: 'backendDown', skipped: 2 };
  const schedule = {
    cron: '0 9 * * 1-5',
    timezone: 'America/Sao_Paulo',
    nextFireAt: '2026-12-19T12:00:00.000Z',
    lastFiredAt: null,
    missed: [miss],
  };

  /** S-02 */
  it('reads the status of the mail, configured or not, with an address or none', () => {
    expect(
      isMailStatusPayload({ configured: true, address: 'me@example.com', lastTestAt: null }),
    ).toBe(true);
    expect(isMailStatusPayload({ configured: false, address: null, lastTestAt: null })).toBe(true);
    expect(isMailStatusPayload({ address: null, lastTestAt: null })).toBe(false);
  });

  /** S-02 */
  it('reads the webhooks a person may use, and a schedule with its missed times', () => {
    expect(isWebhookAllowlistPayload({ entries: [entry] })).toBe(true);
    expect(isWebhookAllowlistPayload({ entries: [] })).toBe(true);
    expect(isWebhookAllowlistEntry({ ...entry, headers: [] })).toBe(true);
    expect(isWorkflowSchedule(schedule)).toBe(true);
    expect(isWorkflowSchedule({ ...schedule, nextFireAt: null, missed: [] })).toBe(true);
    expect(isWorkflowScheduleMiss(miss)).toBe(true);
    expect(isWorkflowScheduleMiss({ ...miss, reason: 'solarFlare' })).toBe(true);
  });

  /** S-02 */
  it('hears a schedule that moved on, and a change from before plan 37 with no schedule', () => {
    const change = { watchId: 'w1', workflowId: 'wf1', change: 'rescheduled', version: 3 };

    expect(isWorkflowDefinitionChangedPayload({ ...change, schedule })).toBe(true);
    expect(isWorkflowDefinitionChangedPayload({ ...change, schedule: null })).toBe(true);
    expect(isWorkflowDefinitionChangedPayload({ ...change, change: 'saved' })).toBe(true);
  });

  /** S-03 — the value of a header never fits where its name goes. */
  it('refuses an entry that carries its headers with their values', () => {
    expect(isWebhookAllowlistEntry({ ...entry, headers: { Authorization: 'Bearer x' } })).toBe(
      false,
    );
    expect(isWebhookAllowlistEntry({ ...entry, headers: undefined })).toBe(false);
    const names = (/** @type {number} */ count) =>
      Array.from({ length: count }, (_, index) => `X-Header-${index}`);
    const max = WEBHOOK_ALLOWLIST_ENTRY_LIMITS.headers.maxItems;
    expect(isWebhookAllowlistEntry({ ...entry, headers: names(max) })).toBe(true);
    expect(isWebhookAllowlistEntry({ ...entry, headers: names(max + 1) })).toBe(false);
  });

  /** S-03 */
  it('bounds the missed times at twenty and the cron at its length', () => {
    const misses = (/** @type {number} */ count) => Array.from({ length: count }, () => miss);
    const most = WORKFLOW_SCHEDULE_LIMITS.missed.maxItems;
    const longest = WORKFLOW_SCHEDULE_LIMITS.cron.maxLength;

    expect(most).toBe(20);
    expect(isWorkflowSchedule({ ...schedule, missed: misses(most) })).toBe(true);
    expect(isWorkflowSchedule({ ...schedule, missed: misses(most + 1) })).toBe(false);
    expect(isWorkflowSchedule({ ...schedule, cron: 'x'.repeat(longest) })).toBe(true);
    expect(isWorkflowSchedule({ ...schedule, cron: 'x'.repeat(longest + 1) })).toBe(false);
  });
});

describe('data, test and run in the editor — plan 42, B-02', () => {
  const step = {
    index: 0,
    step: 'check',
    action: 'verify.run',
    loop: null,
    item: null,
    label: null,
    visit: 1,
    prompt: null,
    next: 'fix',
    decidedBy: 'flow',
    errors: [],
  };

  /** S-04 */
  it('reads a step of a dry-run with and without `simulated`: an older server leaves it out', () => {
    expect(isWorkflowDryRunStep(step)).toBe(true);
    expect(isWorkflowDryRunStep({ ...step, simulated: true, remediation: null })).toBe(true);
    expect(isWorkflowDryRunStep({ ...step, simulated: true, remediation: 'retry' })).toBe(true);
    expect(isWorkflowDryRunStep(without(step, 'visit'))).toBe(false);
  });

  /** S-04, S-141 */
  it('reads a question of a branch, of a value or of a remediation, and one from before', () => {
    const pending = { key: 'check/-/1', step: 'check', options: [] };
    expect(isWorkflowDryRunPending(pending)).toBe(true);
    expect(
      isWorkflowDryRunPending({ ...pending, kind: 'branch', missing: ['steps.check.output.ok'] }),
    ).toBe(true);
    expect(
      isWorkflowDryRunPending({
        ...pending,
        kind: 'remediation',
        options: [{ branch: 0, to: 'next', condition: null, remediation: 'retry' }],
      }),
    ).toBe(true);
    const many = Array.from({ length: 21 }, (_, index) => `inputs.x${String(index)}`);
    expect(isWorkflowDryRunPending({ ...pending, missing: many })).toBe(false);
  });

  /** S-05 */
  it('takes up to 20 failures and a value answer, and a request without them', () => {
    const request = { yaml: null, version: 1, inputs: {}, choices: [], firstBranch: false };
    /** @param {number} count */
    const names = (count) => Array.from({ length: count }, (_, index) => `s${String(index)}`);
    expect(isWorkflowDryRunRequest(request)).toBe(true);
    expect(isWorkflowDryRunRequest({ ...request, from: 'check', failures: names(20) })).toBe(true);
    expect(isWorkflowDryRunRequest({ ...request, failures: names(21) })).toBe(false);
    expect(
      isWorkflowDryRunRequest({
        ...request,
        choices: [{ key: 'steps.check.output.ok', value: 'true' }],
      }),
    ).toBe(true);
    expect(isWorkflowDryRunRequest(without(request, 'choices'))).toBe(false);
  });

  /** S-06 */
  it('refuses a scope, a case, the stats and the activations without their required fields', () => {
    const item = {
      expression: 'inputs.repo',
      group: 'inputs',
      type: 'string',
      description: 'Repository',
      messageKey: null,
      example: '"acme"',
      step: null,
    };
    expect(isWorkflowScopePayload({ step: 'fix', items: [item], sketch: false })).toBe(true);
    expect(isWorkflowScopePayload({ step: 'fix', items: [item] })).toBe(false);
    expect(isWorkflowScopeRequest({ yaml: 'x', step: null })).toBe(true);
    expect(isWorkflowScopeRequest({ step: null })).toBe(false);

    const input = {
      name: 'happy',
      inputs: { repo: 'acme' },
      choices: [{ key: 'check/-/1', branch: 0 }],
      failures: ['check'],
      from: null,
      expectedPath: ['check', 'fix'],
    };
    const stored = {
      ...input,
      id: 'c1',
      createdAt: '2026-12-19T10:00:00.000Z',
      updatedAt: '2026-12-19T10:00:00.000Z',
    };
    expect(isWorkflowTestCaseDetailPayload({ ...stored, expectedPath: null })).toBe(true);
    expect(isWorkflowTestCaseDetailPayload(without(stored, 'name'))).toBe(false);
    expect(isWorkflowTestCaseDetailPayload(stored)).toBe(true);
    expect(isWorkflowTestCaseListPayload({ cases: [stored], limit: 50 })).toBe(true);
    expect(isWorkflowTestCaseListPayload({ cases: [stored] })).toBe(false);
    const result = {
      caseId: 'c1',
      name: 'happy',
      outcome: 'diverged',
      path: ['check', 'done'],
      divergence: { index: 1, expected: 'fix', actual: 'done' },
      messageKey: null,
      params: null,
    };
    expect(isWorkflowTestCaseRunPayload({ results: [result] })).toBe(true);
    expect(isWorkflowTestCaseRunPayload({})).toBe(false);

    const numbers = {
      runs: 3,
      failures: 1,
      avgDurationMs: 1200,
      p90DurationMs: 2000,
      avgCost: '0.120000000',
      costStdDev: '0.010000000',
      p90Cost: '0.130000000',
    };
    const stat = {
      step: 'check',
      numbers,
      lastFailure: { code: 'verificationFailed', at: '2026-12-19T10:00:00.000Z' },
      agents: [{ engine: null, model: null, effort: null, numbers }],
    };
    expect(isWorkflowStepStatsPayload({ runs: 3, costUnit: 'usd', steps: [stat] })).toBe(true);
    expect(isWorkflowStepStatsPayload({ runs: 0, costUnit: 'usd', steps: [] })).toBe(true);
    expect(isWorkflowStepStatsPayload({ runs: 3, steps: [stat] })).toBe(false);
    expect(isWorkflowStepStat(without(stat, 'numbers'))).toBe(false);

    const period = {
      version: 3,
      activatedAt: '2026-12-19T10:00:00.000Z',
      deactivatedAt: null,
      reason: null,
    };
    expect(
      isWorkflowActivationListPayload({ activations: [period], active: 3, previous: null }),
    ).toBe(true);
    expect(isWorkflowActivationListPayload({ activations: [period], active: 3 })).toBe(false);
  });

  /** D-05 */
  it('reads the corrections that add a step and that remove one', () => {
    const fix = {
      kind: 'insertStep',
      path: 'steps',
      field: 'close',
      value: 'action: session.close',
    };
    expect(isWorkflowIssueFix(fix)).toBe(true);
    expect(isWorkflowIssueFix({ ...fix, kind: 'removeStep', value: null })).toBe(true);
  });
});
