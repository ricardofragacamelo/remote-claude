/// Reads a frame as something the app has words for.
///
/// This is the only file that knows both the wire and the session's events. A frame never leaves
/// `data/`: everything above works with [SessionEvent], which is why every ordering rule can be
/// tested without JSON, a socket or a contract.
///
/// A frame it cannot read becomes an [UnreadEvent] rather than nothing. Two different things are
/// going on and both need the resume point to move: an event added to the contract after this
/// build shipped, and a payload missing the field it is about. Dropping either would have the
/// client ask for it again after every reconnection, for ever. A type the contract classifies
/// `silent` — screen state, never the conversation's timeline — becomes a [SilentEvent] instead:
/// a known, deliberate absence, not a gap in the contract (plan 27, D-02, F1 · B-04).
library;

// `McpServer` here is the store's own config shape (plan 13, B-19) — a different thing from this
// file's `McpServer`, the session's live status (plan 13, B-22; plan 08, B-38). Hidden rather than
// imported under a prefix, since nothing in this mapper ever reads the store's.
import 'package:remote_claude/core/network/contracts/protocol.g.dart' hide McpServer;
import 'package:remote_claude/core/conversation/tool_call.dart';
import 'package:remote_claude/core/network/conversation_wire.dart';
import 'package:remote_claude/core/network/tool_wire.dart';
import 'package:remote_claude/features/session/data/mappers/engine_mapper.dart';
import 'package:remote_claude/features/session/data/mappers/pong_mapper.dart';
import 'package:remote_claude/features/session/data/mappers/rewind_mapper.dart';
import 'package:remote_claude/features/session/domain/entities/checkpoint.dart';
import 'package:remote_claude/features/session/domain/entities/conversation.dart';
import 'package:remote_claude/features/session/domain/entities/engine.dart';
import 'package:remote_claude/features/session/domain/entities/insight.dart';
import 'package:remote_claude/features/session/domain/entities/pong.dart';
import 'package:remote_claude/features/session/domain/entities/session_event.dart';

/// The type prefixes of the streams that are not a session.
///
/// `seq` is monotonic **per stream** — a session, or a subscription such as the watch of a folder
/// (docs/architecture/shared/05-websocket-protocol.md#envelope). A `workspace.filesChanged`
/// numbers its watch, never a session: read as an unknown event of the session it would move the
/// session's resume point past events the session never sent, and the next reconnection would ask
/// for a replay that skips them (plan 07, B-05). This app never watches a folder, so these frames
/// only ever reach it by mistake — and are ignored. A followed conversation numbers its `followId`
/// the same way (plan 22, B-24): its frames are the follow's, read by their own mapper.
const List<String> _otherStreams = <String>['workspace.', 'transcript.'];

/// The event in [frame], or `null` when the frame is not part of a session's history.
///
/// A frame with no `seq` is not: a question is asked, not recorded, and it belongs to the
/// permission queue rather than to the transcript. Neither is a frame of another stream, whatever
/// its `seq` says.
SessionEvent? sessionEventFrom(Envelope frame) {
  final int? seq = frame.seq;

  if (seq == null || _otherStreams.any(frame.type.startsWith)) {
    return null;
  }

  return _eventOf(
    frame.type,
    seq,
    frame.payload ?? const <String, Object?>{},
    sessionId: frame.sessionId,
    commandId: frame.correlationId,
    at: frame.ts,
    pong: () => pongFrom(frame),
  );
}

/// The `seq` every event of the history carries: none.
///
/// History is read from the engine's store, not from a live session's buffer, so it has no place in
/// any session's numbering. Zero is at or below every resume point, which is what keeps it from
/// ever moving one (S-21).
const int historySeq = 0;

/// One entry of the history — a frame of the live contract without its envelope — as an event,
/// or `null` when this build cannot read it.
///
/// The **same** function the live frames go through: the transcript sends `message.completed`,
/// `tool.started` and `tool.completed` with the payloads and ids the socket uses, and one reader
/// of that shape is what keeps the two from disagreeing. An entry it cannot read is dropped: it
/// has no `seq` to move past, and one malformed entry should cost the person that entry, not the
/// page.
SessionEvent? historyEventFrom(Object? entry) {
  if (entry is! Map<String, Object?>) {
    return null;
  }

  final Object? type = entry['type'];
  final Object? payload = entry['payload'];

  if (type is! String || payload is! Map<String, Object?>) {
    return null;
  }

  final SessionEvent event = _eventOf(type, historySeq, payload, at: '', pong: () => null);

  return event is UnreadEvent || event is SilentEvent ? null : event;
}

/// What the reader of one event type needs from the frame around the payload.
class _Frame {
  const _Frame(
    this.seq,
    this.payload, {
    required this.type,
    required this.at,
    required this.pong,
    this.sessionId,
    this.commandId,
  });

  final int seq;
  final Map<String, Object?> payload;

  /// The frame's own WS type — what a malformed or an unrecognised-value generic line names
  /// (plan 27, F6 · B-20, U-07/U-09).
  final String type;

  /// When, by the server's clock — empty for the history.
  final String at;
  final Pong? Function() pong;
  final String? sessionId;

  /// The `correlationId` of the frame: the command it answers, when it answers one.
  final String? commandId;
}

/// The generic line for a known event missing a field it requires (U-09) — one per event type per
/// session, same as an unknown WS event (U-06): a published client does not need to say the same
/// thing twice.
GenericSessionEvent _malformed(_Frame frame) => GenericSessionEvent(
  frame.seq,
  reason: GenericReason.malformed,
  id: 'malformed:${frame.type}',
  detail: frame.type,
);

/// The generic line for a known event carrying an enum value this build does not recognise (U-07) —
/// one per (type, field) per session. The event still applies with whatever the rest of its payload
/// gives — the caller is responsible for that half; this only ever builds the line.
GenericSessionEvent _unknownValue(_Frame frame, String field, String value) => GenericSessionEvent(
  frame.seq,
  reason: GenericReason.unknownValue,
  id: 'unknown-value:${frame.type}:$field',
  detail: value,
);

/// One reader per event type. A table rather than a `switch`, so adding an event adds a row, not a
/// branch to a function that already reads a dozen.
const Map<String, SessionEvent Function(_Frame frame)> _readers =
    <String, SessionEvent Function(_Frame frame)>{
      'session.started': _opened,
      'session.statusChanged': _status,
      'message.delta': _fragment,
      'message.completed': _finished,
      'tool.started': _invoked,
      'tool.progress': _output,
      'tool.completed': _toolOutcome,
      'session.tasksChanged': _tasksChanged,
      'turn.completed': _turn,
      'prompt.queued': _queued,
      'prompt.dequeued': _dequeued,
      'session.compacted': _compacted,
      'session.closed': _closed,
      'session.rewound': _rewound,
      'session.mcpStatusChanged': _mcpStatusChanged,
      'session.notice': _notice,
    };

/// Every event's `type` that is screen state, never the conversation's timeline, as a lookup
/// (plan 27, D-02) — generated from the schema, the same list the web reads.
final Set<String> _silentTypes = Set<String>.of(silentEventTypes);

SessionEvent _eventOf(
  String type,
  int seq,
  Map<String, Object?> payload, {
  required String at,
  required Pong? Function() pong,
  String? sessionId,
  String? commandId,
}) {
  final _Frame frame = _Frame(
    seq,
    payload,
    type: type,
    at: at,
    pong: pong,
    sessionId: sessionId,
    commandId: commandId,
  );

  final SessionEvent Function(_Frame frame)? reader = _readers[type];
  if (reader != null) {
    return reader(frame);
  }

  // `_pongOr` is the one case of a frame with no entry in `_readers` that still reads as
  // something: a `diag.pong`, which the contract also classifies `silent`, since it is never part
  // of the conversation either. Tried first, so that classification never shadows the pong itself.
  final SessionEvent fallback = _pongOr(frame);
  if (fallback is PongArrived) {
    return fallback;
  }

  if (_silentTypes.contains(type)) {
    return SilentEvent(frame.seq);
  }

  // A type this build has never heard of (U-06, D-02): drawn as the generic line, once per type per
  // session — a published client has to keep working when the contract gains an event it has never
  // heard of, and now has to say so, where it used to stay invisible.
  return GenericSessionEvent(
    frame.seq,
    reason: GenericReason.unknownEvent,
    id: 'unknown-event:$type',
    detail: type,
  );
}

SessionEvent _opened(_Frame frame) {
  final Map<String, Object?> payload = frame.payload;

  // The payload names it, and the envelope names it too. Either will do; a frame that names it
  // nowhere is one this build cannot act on.
  final String? sessionId = _text(payload, 'sessionId') ?? frame.sessionId;

  return sessionId == null
      ? UnreadEvent(frame.seq)
      : SessionOpened(
          frame.seq,
          sessionId,
          conversation: conversationKeyFrom(payload['conversation']),
          resumedFrom: conversationKeyFrom(payload['resumedFrom']),
          engine: _text(payload, 'engine'),
          capabilities: engineCapabilitiesFrom(payload['capabilities']),
          workspacePath: _text(payload, 'workspacePath'),
          model: _text(payload, 'model'),
          permissionMode: canonicalPermissionMode(_text(payload, 'permissionMode')),
          commandId: frame.commandId,
          workflowRunId: _text(payload, 'workflowRunId'),
        );
}

SessionEvent _pongOr(_Frame frame) {
  final Pong? pong = frame.pong();
  return pong == null ? UnreadEvent(frame.seq) : PongArrived(frame.seq, pong);
}

/// The four levels the contract carries — an unrecognised one reads as [NoticeLevel.notice]: still
/// shown, never hidden, and never mistaken for `error`'s emphasis.
const Map<String, NoticeLevel> _noticeLevels = <String, NoticeLevel>{
  'info': NoticeLevel.info,
  'notice': NoticeLevel.notice,
  'warning': NoticeLevel.warning,
  'error': NoticeLevel.error,
};

/// A `session.notice` read into the event the conversation draws (plan 27, F6 · B-19). Mirrors web's
/// `applyNotice` exactly: an unrecognised `kind` (B-13's own `unknown`, or one this build has no line
/// for yet, U-11) is still read whole, into the same [SessionNotice] — `Conversation` is what decides
/// it draws generically, by the same `_knownNoticeKinds` set web's reducer keeps.
SessionEvent _notice(_Frame frame) {
  final Map<String, Object?> payload = frame.payload;
  final String? noticeId = _text(payload, 'noticeId');

  // Without one, a notice cannot be kept from duplicating on replay — the one field this reader
  // insists on, same as `_finished` insists on `messageId`. Not malformed: nothing more to say.
  if (noticeId == null) {
    return UnreadEvent(frame.seq);
  }

  final Object? origin = payload['origin'];

  return SessionNotice(
    frame.seq,
    noticeId: noticeId,
    kind: _text(payload, 'kind') ?? 'unknown',
    level: _noticeLevels[_text(payload, 'level')] ?? NoticeLevel.notice,
    messageKey: _text(payload, 'messageKey'),
    params: _record(payload, 'params'),
    text: _text(payload, 'text'),
    truncated: payload['truncated'] == true,
    parentToolUseId: _text(payload, 'parentToolUseId'),
    originNative: origin is Map<String, Object?> ? _text(origin, 'native') : null,
    writtenAt: _writtenAt(payload),
  );
}

SessionEvent _status(_Frame frame) {
  final String? raw = _text(frame.payload, 'status');

  if (raw == null) {
    return _malformed(frame);
  }

  final SessionStatus? status = switch (raw) {
    'starting' => SessionStatus.starting,
    'idle' => SessionStatus.idle,
    'thinking' => SessionStatus.thinking,
    'running' => SessionStatus.running,
    'waitingPermission' => SessionStatus.waitingPermission,
    'closed' => SessionStatus.closed,
    _ => null,
  };

  // A value this build does not recognise leaves the session where it was (U-07) — a card in its
  // last known state is still true; a guess at a new one might not be — and the generic line names
  // what arrived. Nothing applies the status itself: not emitting SessionStatusReported at all is
  // what keeps it unchanged.
  return status == null
      ? _unknownValue(frame, 'status', raw)
      : SessionStatusReported(frame.seq, status, at: frame.at);
}

/// The block kinds of a fragment this app draws: the answer, and the thinking before it.
///
/// Anything else — a kind added to the contract after this build shipped — is unread: its `seq`
/// still moves past it, and nothing of it reaches the answer (S-09).
const Set<String> _drawnFragments = <String>{'text', 'thinking'};

SessionEvent _fragment(_Frame frame) {
  final Map<String, Object?> payload = frame.payload;
  final String? messageId = _text(payload, 'messageId');
  final String? delta = _text(payload, 'delta');

  if (messageId == null || delta == null) {
    return _malformed(frame);
  }

  final String blockType = blockTypeOf(payload);

  // A block type this build does not know (U-08): never summed into the answer. The block itself
  // still arrives whole in the `message.completed` that finishes it, drawn generically (U-05) — this
  // just refuses to let its fragments pass as the model's own words in the meantime. Not malformed:
  // the fragment is well-formed, this build just does not stream this kind of content live.
  if (!_drawnFragments.contains(blockType)) {
    return UnreadEvent(frame.seq);
  }

  final String? parent = _text(payload, 'parentToolUseId');

  return blockType == 'thinking'
      ? ThinkingFragment(
          frame.seq,
          messageId: messageId,
          delta: delta,
          at: frame.at,
          parentToolUseId: parent,
        )
      : MessageFragment(
          frame.seq,
          messageId: messageId,
          delta: delta,
          at: frame.at,
          parentToolUseId: parent,
        );
}

/// What a fragment is part of, as the frame says — absent reads as the answer.
String blockTypeOf(Map<String, Object?> payload) => _text(payload, 'blockType') ?? 'text';

SessionEvent _finished(_Frame frame) {
  final Map<String, Object?> payload = frame.payload;
  final String? messageId = _text(payload, 'messageId');

  if (messageId == null) {
    return _malformed(frame);
  }

  final List<Map<String, Object?>> blocks = payload['content'] is List<Object?>
      ? (payload['content']! as List<Object?>).whereType<Map<String, Object?>>().toList()
      : const <Map<String, Object?>>[];
  final Object? injected = payload['injected'];
  final String? injectedKind = injected is Map<String, Object?> ? _text(injected, 'kind') : null;

  return MessageFinished(
    frame.seq,
    messageId: messageId,
    // Only `text` and `image` become a block of the message, in the order the model gave them.
    // Thinking has a field of its own, and a block that calls a tool is drawn as the tool.
    blocks: <MessageBlock>[
      for (final Map<String, Object?> block in blocks) ?_messageBlockOf(block),
    ],
    isFromUser: _text(payload, 'role') == 'user',
    thoughts: <Thought>[for (final Map<String, Object?> block in blocks) ?_thoughtOf(block)],
    at: frame.at,
    writtenAt: _writtenAt(payload),
    parentToolUseId: _text(payload, 'parentToolUseId'),
    injectedKind: injectedKind,
    injectedName: injected is Map<String, Object?> ? _text(injected, 'name') : null,
  );
}

/// Block types never drawn as part of the message, with the reason neither is the generic line of
/// U-05: `thinking` and `redactedThinking` have their own path (`_thoughtOf`, into `thoughts`, never
/// `blocks`); `toolUse` and `toolResult` are drawn whole as their own tool, elsewhere in the timeline
/// (plan 28, S-88). The adapter's own canonicalisation of the engine's own block kinds (plan 28,
/// B-30) happens before anything reaches the wire, live or from the history — this build never has
/// to recognise the engine's own spelling of a kind it already knows under its canonical name, and
/// must not (neutral core): a client that somehow received the engine's own spelling anyway reads
/// it as any other block it does not know (U-05), never silently.
const Set<String> _silentBlockTypes = <String>{
  'thinking',
  'redactedThinking',
  'toolUse',
  'toolResult',
};

/// The block of a message [block] becomes, in the order it arrived — `null` for an item that is not
/// one of the exclusions above. A type this build does not know otherwise (U-05) is drawn
/// generically, with its own text when it has one, never dropped in silence.
MessageBlock? _messageBlockOf(Map<String, Object?> block) {
  final Object? type = block['type'];

  if (type is! String || _silentBlockTypes.contains(type)) {
    return null;
  }

  return switch (type) {
    'text' => TextBlock(_text(block, 'text') ?? '', blockId: _text(block, 'blockId')),
    'image' => ImageBlock(_imageOf(block)),
    _ => UnknownBlock(type, text: _text(block, 'text') ?? '', blockId: _text(block, 'blockId')),
  };
}

/// An image block, as the marker it travels as: its type and size, never the bytes (plan 22, D-09).
/// A size that is not a whole, non-negative number is not one.
PromptImage _imageOf(Map<String, Object?> block) {
  final Object? size = block['size'];

  return PromptImage(
    blockId: _text(block, 'blockId'),
    mediaType: _text(block, 'mediaType'),
    size: size is int && size >= 0 ? size : null,
  );
}

/// What the model said a call is for. Blank is not a title: the tool keeps the label it has without
/// one (plan 22, D-05).
String? _titleOf(Map<String, Object?> payload) {
  final String? title = _text(payload, 'title');
  return title == null || title.trim().isEmpty ? null : title;
}

/// When the history wrote the entry of [payload] — empty live, and from a server older than it.
String _writtenAt(Map<String, Object?> payload) => _text(payload, 'at') ?? '';

/// A block of thinking, or `null` for any other kind.
Thought? _thoughtOf(Map<String, Object?> block) => switch (block['type']) {
  'thinking' => Thought(_text(block, 'thinking') ?? '', blockId: _text(block, 'blockId')),
  'redactedThinking' => Thought('', isRedacted: true, blockId: _text(block, 'blockId')),
  _ => null,
};

SessionEvent _invoked(_Frame frame) {
  final Map<String, Object?> payload = frame.payload;
  final String? toolUseId = _text(payload, 'toolUseId');
  // What the row is drawn by: the kind and the label the backend built — never the engine's own name
  // for the tool, which this build does not read (plan 28, B-19).
  final ToolCall? call = toolCallFrom(payload);

  if (toolUseId == null || call == null) {
    return _malformed(frame);
  }

  return ToolInvoked(
    frame.seq,
    toolUseId: toolUseId,
    call: call,
    parentToolUseId: _text(payload, 'parentToolUseId'),
    title: _titleOf(payload),
    writtenAt: _writtenAt(payload),
  );
}

SessionEvent _output(_Frame frame) {
  final String? toolUseId = _text(frame.payload, 'toolUseId');
  final String? chunk = _text(frame.payload, 'chunk');

  return toolUseId == null || chunk == null
      ? UnreadEvent(frame.seq)
      : ToolOutput(frame.seq, toolUseId: toolUseId, chunk: chunk);
}

SessionEvent _toolOutcome(_Frame frame) {
  final String? toolUseId = _text(frame.payload, 'toolUseId');
  final String? raw = _text(frame.payload, 'status');

  if (toolUseId == null || raw == null) {
    return UnreadEvent(frame.seq);
  }

  final ToolStatus? status = switch (raw) {
    'succeeded' => ToolStatus.succeeded,
    'failed' => ToolStatus.failed,
    'denied' => ToolStatus.denied,
    _ => null,
  };

  // A value this build does not recognise leaves the tool where it was (U-07) — the generic line
  // names it — the same rule `_status` applies to the session's own.
  return status == null
      ? _unknownValue(frame, 'status', raw)
      : ToolFinished(
          frame.seq,
          toolUseId: toolUseId,
          status: status,
          summary: _text(frame.payload, 'summary'),
          writtenAt: _writtenAt(frame.payload),
          question: _record(frame.payload, 'question'),
          attachments: _attachmentsOf(frame.payload),
        );
}

/// One attachment of a `tool.completed`, read by its own `kind` (plan 27, F6 · B-22) — an entry
/// with no readable `kind` is dropped: B-20's generic line is for a kind this build cannot
/// classify, not for one missing its own classifier.
ToolAttachment? _attachmentOf(Object? raw) {
  if (raw is! Map<String, Object?>) {
    return null;
  }

  final String? kind = _text(raw, 'kind');

  if (kind == 'image') {
    final Object? size = raw['size'];
    return ImageAttachment(
      blockId: _text(raw, 'blockId'),
      mediaType: _text(raw, 'mediaType'),
      size: size is int ? size : null,
    );
  }
  if (kind == 'link') {
    return LinkAttachment(uri: _text(raw, 'uri'), title: _text(raw, 'title'));
  }
  if (kind == null) {
    return null;
  }

  return UnknownAttachment(type: _text(raw, 'type'));
}

List<ToolAttachment> _attachmentsOf(Map<String, Object?> payload) {
  final Object? raw = payload['attachments'];

  return raw is List<Object?>
      ? <ToolAttachment>[for (final Object? each in raw) ?_attachmentOf(each)]
      : const <ToolAttachment>[];
}

/// The states of a task, as the contract writes them.
const Map<String, TaskStatus> _taskStatuses = <String, TaskStatus>{
  'pending': TaskStatus.pending,
  'inProgress': TaskStatus.inProgress,
  'completed': TaskStatus.completed,
};

/// The whole task list, as it is now (plan 28, B-22) — the same reader live and in the history, so a
/// reload draws the list the stream drew. A task this build cannot read — a state added after it
/// shipped — is left out; the rest of the list still is the agent's.
SessionEvent _tasksChanged(_Frame frame) {
  final Object? tasks = frame.payload['tasks'];

  return tasks is! List<Object?>
      ? UnreadEvent(frame.seq)
      : TasksChanged(frame.seq, <SessionTask>[
          for (final Object? task in tasks) ?_taskOf(task),
        ], writtenAt: _writtenAt(frame.payload));
}

SessionTask? _taskOf(Object? entry) {
  if (entry is! Map<String, Object?>) {
    return null;
  }

  final String? id = _text(entry, 'id');
  final String? title = _text(entry, 'title');
  final TaskStatus? status = _taskStatuses[entry['status']];

  return id == null || title == null || status == null
      ? null
      : SessionTask(id: id, title: title, status: status, activeTitle: _text(entry, 'activeTitle'));
}

/// How the contract names an outcome, to the enum of it — never the engine's own subtype
/// (ADR-025). A value this build does not recognise reads as [TurnOutcome.failed]: an unlabelled
/// failure is still the truth, where a guess at its label would not be.
const Map<String, TurnOutcome> _turnOutcomes = <String, TurnOutcome>{
  'completed': TurnOutcome.completed,
  'limitReached': TurnOutcome.limitReached,
  'budgetExceeded': TurnOutcome.budgetExceeded,
  'failed': TurnOutcome.failed,
  'cancelled': TurnOutcome.cancelled,
};

/// The outcome of a `turn.completed` — absent entirely, it is [TurnOutcome.completed]: a backend
/// from before this field existed never sent a failed-looking turn at all, so one with no outcome
/// reads the same way it always did, not as a failure that was never one.
TurnOutcome _turnOutcome(Map<String, Object?> payload) {
  final String? outcome = _text(payload, 'outcome');
  return outcome == null ? TurnOutcome.completed : _turnOutcomes[outcome] ?? TurnOutcome.failed;
}

SessionEvent _turn(_Frame frame) {
  final String? turnId = _text(frame.payload, 'turnId');
  final String? costUsd = _text(frame.payload, 'costUsd');
  final Object? durationMs = frame.payload['durationMs'];
  final Object? usage = frame.payload['usage'];
  final Map<String, Object?> tokens = usage is Map<String, Object?>
      ? usage
      : const <String, Object?>{};

  // No cost is not an unreadable turn: the engine reports none (plan 28, B-29, S-86).
  if (turnId == null || durationMs is! int) {
    return _malformed(frame);
  }

  return TurnFinished(
    frame.seq,
    TurnSummary(
      turnId: turnId,
      outcome: _turnOutcome(frame.payload),
      costUsd: costUsd,
      durationMs: durationMs,
      inputTokens: _int(tokens, 'inputTokens'),
      outputTokens: _int(tokens, 'outputTokens'),
      cacheReadTokens: _int(tokens, 'cacheReadTokens'),
      cacheWriteTokens: _int(tokens, 'cacheWriteTokens'),
      reasoningTokens: _int(tokens, 'reasoningTokens'),
      webSearches: _int(tokens, 'webSearches'),
    ),
  );
}

SessionEvent _queued(_Frame frame) {
  final String? queueId = _text(frame.payload, 'queueId');

  return queueId == null
      ? UnreadEvent(frame.seq)
      : PromptQueued(
          frame.seq,
          QueuedPrompt(
            queueId: queueId,
            promptedBy: _text(frame.payload, 'promptedBy') ?? '',
            preview: _text(frame.payload, 'preview') ?? '',
          ),
        );
}

SessionEvent _dequeued(_Frame frame) {
  final String? queueId = _text(frame.payload, 'queueId');
  return queueId == null ? UnreadEvent(frame.seq) : PromptDequeued(frame.seq, queueId: queueId);
}

SessionEvent _compacted(_Frame frame) {
  final Object? preTokens = frame.payload['preTokens'];

  return ContextCompacted(
    frame.seq,
    trigger: _text(frame.payload, 'trigger') ?? 'auto',
    preTokens: preTokens is int ? preTokens : null,
    compactionId: _text(frame.payload, 'compactionId'),
  );
}

SessionEvent _closed(_Frame frame) {
  final String? raw = _text(frame.payload, 'reason');

  if (raw == null) {
    return _malformed(frame);
  }

  final SessionCloseReason? reason = switch (raw) {
    'closedByUser' => SessionCloseReason.closedByUser,
    'completed' => SessionCloseReason.completed,
    'failed' => SessionCloseReason.failed,
    'auditUnavailable' => SessionCloseReason.auditUnavailable,
    'shutdown' => SessionCloseReason.shutdown,
    'idleTimeout' => SessionCloseReason.idleTimeout,
    _ => null,
  };

  return reason == null
      ? _unknownValue(frame, 'reason', raw)
      : SessionFinished(frame.seq, SessionEnding(reason: reason, at: frame.at));
}

SessionEvent _rewound(_Frame frame) {
  final RewindOutcome? outcome = rewindOutcomeFrom(frame.payload);

  return outcome == null ? _malformed(frame) : FilesRewound(frame.seq, outcome);
}

/// The statuses an MCP server carries, as the contract words them (plan 13, B-22).
const Map<String, McpStatus> _mcpStatuses = <String, McpStatus>{
  'connected': McpStatus.connected,
  'failed': McpStatus.failed,
  'needs-auth': McpStatus.needsAuth,
  'pending': McpStatus.pending,
  'disabled': McpStatus.disabled,
};

/// Where an MCP server's definition came from, as the contract words it — an id this build does not
/// know is `other`, on purpose: an unrecognised source is never promoted to `ours` (S-93).
const Map<String, McpSource> _mcpSources = <String, McpSource>{
  'ours': McpSource.ours,
  'project': McpSource.project,
  'plugin': McpSource.plugin,
};

/// The MCP servers of a session, every time, whole (plan 13, B-22). A server missing a required
/// field, or carrying a status this build does not know, is left out rather than shown wrong — the
/// rest of the list still answers for the session.
SessionEvent _mcpStatusChanged(_Frame frame) {
  final Object? servers = frame.payload['servers'];

  return servers is! List<Object?>
      ? UnreadEvent(frame.seq)
      : McpStatusChanged(frame.seq, <McpServer>[
          for (final Object? entry in servers) ?_mcpServerOf(entry),
        ]);
}

McpServer? _mcpServerOf(Object? entry) {
  if (entry is! Map<String, Object?>) {
    return null;
  }

  final String? name = _text(entry, 'name');
  final McpStatus? status = _mcpStatuses[entry['status']];

  if (name == null || status == null) {
    return null;
  }

  return McpServer(
    name: name,
    status: status,
    source: _mcpSources[entry['source']] ?? McpSource.other,
    toolCount: entry['toolCount'] is int ? entry['toolCount']! as int : 0,
    error: status == McpStatus.failed ? _text(entry, 'error') : null,
  );
}

/// The object at [key], or `null` when it is absent or not one.
Map<String, Object?>? _record(Map<String, Object?> payload, String key) => switch (payload[key]) {
  final Map<String, Object?> value => value,
  _ => null,
};

/// A string field, or `null` when it is absent or is something else.
String? _text(Map<String, Object?> payload, String key) => switch (payload[key]) {
  final String value => value,
  _ => null,
};

/// A number field, or `null` when it is absent or is something else (plan 26, B-17, S-62) — never
/// zero for a field the engine did not report.
int? _int(Map<String, Object?> payload, String key) => switch (payload[key]) {
  final int value => value,
  _ => null,
};
