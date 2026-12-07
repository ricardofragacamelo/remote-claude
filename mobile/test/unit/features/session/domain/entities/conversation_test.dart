/// The conversation as one ordered list of entries, and the three rules of the stream over it.
///
/// Plan 10, B-05: every scenario the two separate lists had (S-28…S-31, S-77, S-78, S-15, S-21 of
/// plans 01 and 04) is here, over the one list, beside the new ones (S-06…S-08). None left without
/// going somewhere (R-05).
library;

import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/features/session/domain/entities/checkpoint.dart';
import 'package:remote_claude/features/session/domain/entities/conversation.dart';
import 'package:remote_claude/features/session/domain/entities/pong.dart';
import 'package:remote_claude/features/session/domain/entities/session_event.dart';

import '../../../../../support/builders/conversations.dart';
import '../../../../../support/builders/tools.dart';

/// Every event in order, from nothing.
Conversation applyAll(List<SessionEvent> events) =>
    events.fold(const Conversation(), (Conversation state, SessionEvent e) => state.apply(e));

/// The ids of the entries, in order — what the screen draws, top to bottom.
List<String> idsOf(Conversation conversation) =>
    conversation.entries.map((ConversationEntry entry) => entry.entryId).toList(growable: false);

void main() {
  group('Conversation', () {
    test('starts empty, and stops being empty as soon as anything arrives', () {
      expect(const Conversation().isEmpty, isTrue);
      expect(
        const Conversation(
          entries: <ConversationEntry>[
            StreamMessage(messageId: 'm', blocks: <MessageBlock>[TextBlock('x')]),
          ],
        ).isEmpty,
        isFalse,
      );
    });

    test('a copy keeps what it was not asked to change, and can replace every field', () {
      const Conversation before = Conversation(status: SessionStatus.running, lastSeq: 4);

      expect(before.copyWith(lastSeq: 5).status, SessionStatus.running);

      final Conversation after = before.copyWith(
        status: SessionStatus.closed,
        lastSeq: 9,
        entries: <ConversationEntry>[const StreamMessage(messageId: 'm')],
        queue: <QueuedPrompt>[const QueuedPrompt(queueId: 'q', promptedBy: 'web', preview: 'p')],
        facts: const SessionFacts(model: 'sonnet'),
        lastTurn: const TurnSummary(turnId: 'turn', costUsd: '0.01', durationMs: 10),
        ending: const SessionEnding(reason: SessionCloseReason.completed, at: 'now'),
      );

      expect(after.status, SessionStatus.closed);
      expect(after.lastSeq, 9);
      expect(after.messages.single.messageId, 'm');
      expect(after.queue.single.queueId, 'q');
      expect(after.facts.model, 'sonnet');
      expect(after.lastTurn?.turnId, 'turn');
      expect(after.ending?.reason, SessionCloseReason.completed);
    });

    test('compares by value, so a rebuild is not a change', () {
      // ignore_for_file: prefer_const_constructors
      expect(Conversation(), Conversation());
      expect(Conversation(lastSeq: 1), isNot(Conversation(lastSeq: 2)));
      expect(SessionFacts(model: 'a'), SessionFacts(model: 'a'));
    });

    test('a turn runs while the model thinks, a tool runs, or a question waits', () {
      for (final SessionStatus status in SessionStatus.values) {
        expect(
          Conversation(status: status).isTurnRunning,
          const <SessionStatus>{
            SessionStatus.thinking,
            SessionStatus.running,
            SessionStatus.waitingPermission,
          }.contains(status),
          reason: '$status',
        );
      }
    });

    test('TurnSummary and SessionEnding compare by value', () {
      expect(
        TurnSummary(turnId: 't', costUsd: '0.01', durationMs: 1),
        TurnSummary(turnId: 't', costUsd: '0.01', durationMs: 1),
      );
      expect(
        SessionEnding(reason: SessionCloseReason.failed, at: 'now'),
        isNot(SessionEnding(reason: SessionCloseReason.shutdown, at: 'now')),
      );
    });
  });

  group('the order of the conversation — S-06', () {
    test('a message, a tool and a message are three entries in the order of the seq', () {
      final Conversation after = applyAll(<SessionEvent>[
        const MessageFinished(
          1,
          messageId: 'm1',
          blocks: <MessageBlock>[TextBlock('let me look')],
          isFromUser: false,
        ),
        ToolInvoked(2, toolUseId: 't1', call: shellLs),
        const MessageFinished(
          3,
          messageId: 'm2',
          blocks: <MessageBlock>[TextBlock('found it')],
          isFromUser: false,
        ),
      ]);

      expect(idsOf(after), <String>['message:m1', 'tool:t1', 'message:m2']);
    });

    test('the end of each turn and a compaction are entries in their place', () {
      final Conversation after = applyAll(<SessionEvent>[
        const MessageFinished(
          1,
          messageId: 'm1',
          blocks: <MessageBlock>[TextBlock('done')],
          isFromUser: false,
        ),
        const TurnFinished(2, TurnSummary(turnId: 'turn-1', costUsd: '0.1', durationMs: 5)),
        const ContextCompacted(3, trigger: 'manual', preTokens: 9000),
        const MessageFinished(
          4,
          messageId: 'm2',
          blocks: <MessageBlock>[TextBlock('again')],
          isFromUser: false,
        ),
      ]);

      expect(idsOf(after), <String>['message:m1', 'turn:turn-1', 'compaction:3', 'message:m2']);
      expect(after.lastTurn?.turnId, 'turn-1');
      expect((after.entries[2] as CompactionLine).preTokens, 9000);
    });

    test('a turn delivered twice is one entry', () {
      const TurnSummary turn = TurnSummary(turnId: 'turn-1', costUsd: '0.1', durationMs: 5);
      final Conversation after = applyAll(<SessionEvent>[
        const TurnFinished(1, turn),
        const TurnFinished(2, turn),
      ]);

      expect(idsOf(after), <String>['turn:turn-1']);
    });
  });

  group('the three rules of the stream', () {
    test('S-07 · S-28 · discards an event whose seq was already applied', () {
      final Conversation after = applyAll(<SessionEvent>[
        const MessageFragment(5, messageId: 'm1', delta: 'one'),
        const MessageFragment(5, messageId: 'm1', delta: 'two'),
        const MessageFragment(4, messageId: 'm1', delta: 'three'),
      ]);

      expect(after.messages.single.text, 'one');
      expect(after.lastSeq, 5);
    });

    test('S-30 · accumulates fragments, and the finished block replaces them', () {
      final Conversation streaming = applyAll(<SessionEvent>[
        const MessageFragment(1, messageId: 'm1', delta: 'Hel'),
        const MessageFragment(2, messageId: 'm1', delta: 'lo'),
      ]);

      expect(streaming.messages.single.text, 'Hello');
      expect(streaming.messages.single.isComplete, isFalse);

      final Conversation whole = streaming.apply(
        const MessageFinished(
          3,
          messageId: 'm1',
          blocks: <MessageBlock>[TextBlock('Hello, world')],
          isFromUser: false,
        ),
      );

      expect(whole.messages.single.text, 'Hello, world');
      expect(whole.messages.single.isComplete, isTrue);
    });

    test('S-31 · two messages in flight do not mix their text', () {
      final Conversation after = applyAll(<SessionEvent>[
        const MessageFragment(1, messageId: 'm1', delta: 'left '),
        const MessageFragment(2, messageId: 'm2', delta: 'right '),
        const MessageFragment(3, messageId: 'm1', delta: 'one'),
        const MessageFragment(4, messageId: 'm2', delta: 'two'),
      ]);

      expect(after.messages.map((StreamMessage m) => m.text), <String>['left one', 'right two']);
    });

    test('a fragment after a block finished starts the next block of the same message', () {
      final Conversation after = applyAll(<SessionEvent>[
        const MessageFinished(
          1,
          messageId: 'm1',
          blocks: <MessageBlock>[TextBlock('first. ')],
          isFromUser: false,
        ),
        const MessageFragment(2, messageId: 'm1', delta: 'second'),
      ]);

      expect(after.messages.single.text, 'first. second');
      expect(after.messages.single.isComplete, isFalse);
    });

    test('a block that calls a tool adds nothing, and never erases the answer before it', () {
      final Conversation after = applyAll(<SessionEvent>[
        const MessageFinished(
          1,
          messageId: 'm1',
          blocks: <MessageBlock>[TextBlock('let me run it')],
          isFromUser: false,
        ),
        const MessageFinished(2, messageId: 'm1', blocks: <MessageBlock>[], isFromUser: false),
      ]);

      expect(after.messages.single.text, 'let me run it');
    });

    test('a block with no text for a message nothing announced opens no empty message', () {
      final Conversation after = const Conversation().apply(
        const MessageFinished(1, messageId: 'm1', blocks: <MessageBlock>[], isFromUser: false),
      );

      expect(after.isEmpty, isTrue);
    });

    test('a block finished twice under one message is added once', () {
      final Conversation after = applyAll(<SessionEvent>[
        const MessageFinished(
          1,
          messageId: 'm1',
          blocks: <MessageBlock>[TextBlock('same')],
          isFromUser: false,
        ),
        const MessageFinished(
          2,
          messageId: 'm1',
          blocks: <MessageBlock>[TextBlock('same')],
          isFromUser: false,
        ),
      ]);

      expect(after.messages.single.blocks, const <MessageBlock>[TextBlock('same')]);
    });

    test('a message that finished without any fragment before it is still shown', () {
      final Conversation after = const Conversation().apply(
        const MessageFinished(
          1,
          messageId: 'm1',
          blocks: <MessageBlock>[TextBlock('only')],
          isFromUser: true,
        ),
      );

      expect(after.messages.single.text, 'only');
      expect(after.messages.single.isFromUser, isTrue);
    });

    test('S-77 · an event this build cannot read changes nothing but the resume point', () {
      final Conversation after = const Conversation(
        status: SessionStatus.idle,
      ).apply(const UnreadEvent(9));

      expect(after.status, SessionStatus.idle);
      expect(after.isEmpty, isTrue);
      expect(after.lastSeq, 9);
    });

    test(
      'plan 27, F1 · B-04 — a type the contract classifies silent changes nothing but the resume point either',
      () {
        final Conversation after = const Conversation(
          status: SessionStatus.idle,
        ).apply(const SilentEvent(9));

        expect(after.status, SessionStatus.idle);
        expect(after.isEmpty, isTrue);
        expect(after.lastSeq, 9);
      },
    );

    test('S-78 · a tool invoked again by the replay starts over, in its place', () {
      final Conversation after = applyAll(<SessionEvent>[
        ToolInvoked(1, toolUseId: 't1', call: shellLs),
        const ToolOutput(2, toolUseId: 't1', chunk: 'output'),
        const MessageFinished(
          3,
          messageId: 'm1',
          blocks: <MessageBlock>[TextBlock('meanwhile')],
          isFromUser: false,
        ),
        ToolInvoked(4, toolUseId: 't1', call: shellLs),
      ]);

      expect(idsOf(after), <String>['tool:t1', 'message:m1']);
      expect(after.tools.single.elapsed, isNull);
    });

    test(
      'S-51 · B-14 · three ticks in a row: the line keeps the last one, and OUT never moves',
      () {
        final Conversation after = applyAll(<SessionEvent>[
          ToolInvoked(1, toolUseId: 't1', call: shellLs),
          const ToolOutput(2, toolUseId: 't1', chunk: '1s'),
          const ToolOutput(3, toolUseId: 't1', chunk: '2s'),
          const ToolOutput(4, toolUseId: 't1', chunk: '3s'),
        ]);

        expect(after.tools.single.elapsed, '3s');
        expect(after.tools.single.status, ToolStatus.running);
        expect(after.tools.single.summary, isNull);
      },
    );

    test('B-14 · the elapsed time replaces, never accumulates — the end is the last tick', () {
      final Conversation after = applyAll(<SessionEvent>[
        ToolInvoked(1, toolUseId: 't1', call: shellLs),
        const ToolOutput(2, toolUseId: 't1', chunk: '1s'),
        const ToolOutput(3, toolUseId: 't1', chunk: '2s'),
        const ToolFinished(4, toolUseId: 't1', status: ToolStatus.succeeded, summary: 'done'),
      ]);

      expect(after.tools.single.elapsed, '2s');
      expect(after.tools.single.status, ToolStatus.succeeded);
      expect(after.tools.single.summary, 'done');
    });

    test('S-53 · B-14 · a tick out of order, after the tool finished, does not reopen it', () {
      final Conversation after = applyAll(<SessionEvent>[
        ToolInvoked(1, toolUseId: 't1', call: shellLs),
        const ToolFinished(2, toolUseId: 't1', status: ToolStatus.succeeded, summary: 'done'),
        const ToolOutput(3, toolUseId: 't1', chunk: '9s'),
      ]);

      expect(after.tools.single.status, ToolStatus.succeeded);
      expect(after.tools.single.summary, 'done');
    });

    test('S-103 · keeps on the tool the question its end carried', () {
      const Map<String, Object?> question = <String, Object?>{'outcome': 'declined'};
      final Conversation after = applyAll(<SessionEvent>[
        ToolInvoked(1, toolUseId: 't1', call: questionCall()),
        const ToolFinished(2, toolUseId: 't1', status: ToolStatus.denied, question: question),
      ]);

      expect(after.tools.single.question, question);
    });

    test('anything about a tool nobody invoked changes nothing', () {
      final Conversation after = applyAll(<SessionEvent>[
        const ToolOutput(1, toolUseId: 'unknown', chunk: 'lost'),
        const ToolFinished(2, toolUseId: 'unknown', status: ToolStatus.failed),
      ]);

      expect(after.isEmpty, isTrue);
    });
  });

  group('plan 26, B-18 · a subagent\'s own text and thinking', () {
    test('a message of a subagent carries its parentToolUseId, and is not lost', () {
      final Conversation after = applyAll(<SessionEvent>[
        const MessageFragment(1, messageId: 'm1', delta: 'wor', parentToolUseId: 'agent-1'),
        const MessageFinished(
          2,
          messageId: 'm1',
          blocks: <MessageBlock>[TextBlock('working on it')],
          isFromUser: false,
          parentToolUseId: 'agent-1',
        ),
      ]);

      expect(after.messages.single.text, 'working on it');
      expect(after.messages.single.parentToolUseId, 'agent-1');
    });

    test('a thinking of a subagent carries its parentToolUseId, and is not lost', () {
      final Conversation after = applyAll(<SessionEvent>[
        const ThinkingFragment(1, messageId: 'm1', delta: 'hmm', parentToolUseId: 'agent-1'),
      ]);

      final ThinkingEntry thinking = after.entries.whereType<ThinkingEntry>().single;
      expect(thinking.text, 'hmm');
      expect(thinking.parentToolUseId, 'agent-1');
    });

    test('a subagent\'s message never interleaves with the main conversation\'s own', () {
      final Conversation after = applyAll(<SessionEvent>[
        const MessageFragment(1, messageId: 'main', delta: 'top-level'),
        const MessageFragment(2, messageId: 'sub', delta: 'nested', parentToolUseId: 'agent-1'),
      ]);

      final StreamMessage main = after.messages.firstWhere((m) => m.messageId == 'main');
      final StreamMessage sub = after.messages.firstWhere((m) => m.messageId == 'sub');
      expect(main.parentToolUseId, isNull);
      expect(sub.parentToolUseId, 'agent-1');
    });

    test('S-65 · the seq advances for a subagent frame too, and a replay does not duplicate', () {
      final Conversation after = applyAll(<SessionEvent>[
        const MessageFragment(1, messageId: 'm1', delta: 'a', parentToolUseId: 'agent-1'),
        const MessageFinished(
          2,
          messageId: 'm1',
          blocks: <MessageBlock>[TextBlock('a')],
          isFromUser: false,
          parentToolUseId: 'agent-1',
        ),
      ]);

      expect(after.lastSeq, 2);

      final Conversation replayed = after.apply(
        const MessageFinished(
          2,
          messageId: 'm1',
          blocks: <MessageBlock>[TextBlock('a')],
          isFromUser: false,
          parentToolUseId: 'agent-1',
        ),
      );

      expect(replayed.messages, after.messages);
    });

    test('S-68 · entriesUnder splits the main conversation from each subagent\'s own', () {
      final Conversation after = applyAll(<SessionEvent>[
        ToolInvoked(1, toolUseId: 'main-tool', call: shellLs),
        ToolInvoked(
          2,
          toolUseId: 'agent-1',
          call: aToolCall(kind: 'agent'),
        ),
        ToolInvoked(3, toolUseId: 'nested-tool', call: shellLs, parentToolUseId: 'agent-1'),
        const MessageFragment(4, messageId: 'm1', delta: 'hi', parentToolUseId: 'agent-1'),
      ]);

      expect(after.entriesUnder(null).map((ConversationEntry e) => e.entryId), <String>[
        'tool:main-tool',
        'tool:agent-1',
      ]);
      expect(after.entriesUnder('agent-1').map((ConversationEntry e) => e.entryId), <String>[
        'tool:nested-tool',
        'message:m1',
      ]);
      expect(after.entriesUnder('nested-tool'), isEmpty);
    });

    test('S-64 · a subagent\'s frame that arrives before its own tool.started is never lost', () {
      // The child is tagged by the parent's toolUseId the instant its own frame arrives — nothing
      // is buffered, because entriesUnder reads the tag, not a tree somebody had to build in order
      // (D-26): the agent's own tool.started has not arrived yet, and the text is already there,
      // findable by the id its own card will have.
      final Conversation beforeTheCard = applyAll(<SessionEvent>[
        const MessageFragment(
          1,
          messageId: 'm1',
          delta: 'already working',
          parentToolUseId: 'agent-1',
        ),
      ]);

      expect(beforeTheCard.entriesUnder('agent-1').single.entryId, 'message:m1');
      expect(beforeTheCard.entriesUnder(null), isEmpty);

      // The card arrives after: nothing more to attach, nothing lost, nothing duplicated.
      final Conversation afterTheCard = beforeTheCard.apply(
        ToolInvoked(
          2,
          toolUseId: 'agent-1',
          call: aToolCall(kind: 'agent'),
        ),
      );

      expect(afterTheCard.entriesUnder(null).single.entryId, 'tool:agent-1');
      expect(afterTheCard.entriesUnder('agent-1').single.entryId, 'message:m1');
    });
  });

  group('thinking, an entry of its own — S-08', () {
    test('fragments of thinking become one thinking entry, never the answer', () {
      final Conversation after = applyAll(<SessionEvent>[
        const ThinkingFragment(1, messageId: 'm1', delta: 'hmm, ', at: '2026-09-14T12:00:00Z'),
        const ThinkingFragment(2, messageId: 'm1', delta: 'the build'),
        const MessageFragment(3, messageId: 'm1', delta: 'It broke', at: '2026-09-14T12:00:04Z'),
      ]);

      expect(idsOf(after), <String>['thinking:m1:0', 'message:m1']);
      expect(after.thinking.single.text, 'hmm, the build');
      expect(after.messages.single.text, 'It broke');
      // The answer starting is when the thinking stopped.
      expect(after.thinking.single.isComplete, isTrue);
      expect(after.thinking.single.duration, const Duration(seconds: 4));
    });

    test('nor when the message.completed of the answer arrives', () {
      final Conversation after = applyAll(<SessionEvent>[
        const ThinkingFragment(1, messageId: 'm1', delta: 'reasoning'),
        const MessageFinished(
          2,
          messageId: 'm1',
          blocks: <MessageBlock>[TextBlock('the answer')],
          isFromUser: false,
          thoughts: <Thought>[Thought('reasoning, whole')],
        ),
      ]);

      expect(after.messages.single.text, 'the answer');
      expect(after.thinking.single.text, 'reasoning, whole');
      expect(after.thinking.single.isComplete, isTrue);
    });

    test('a thinking block finished on its own completes the one arriving, with its time', () {
      final Conversation after = applyAll(<SessionEvent>[
        const ThinkingFragment(1, messageId: 'm1', delta: 'a', at: '2026-09-14T12:00:00Z'),
        const MessageFinished(
          2,
          messageId: 'm1',
          blocks: <MessageBlock>[],
          isFromUser: false,
          thoughts: <Thought>[Thought('')],
          at: '2026-09-14T12:00:02Z',
        ),
      ]);

      // An empty finished text keeps what arrived rather than erasing it.
      expect(after.thinking.single.text, 'a');
      expect(after.thinking.single.duration, const Duration(seconds: 2));
      expect(after.messages, isEmpty);
    });

    test('S-60 · three thinkings between two tools are five entries in the order they came', () {
      final Conversation after = applyAll(<SessionEvent>[
        const ThinkingFragment(1, messageId: 'm1', delta: 'one'),
        ToolInvoked(2, toolUseId: 't1', call: readA),
        const ThinkingFragment(3, messageId: 'm2', delta: 'two'),
        ToolInvoked(4, toolUseId: 't2', call: readA),
        const ThinkingFragment(5, messageId: 'm3', delta: 'three'),
      ]);

      expect(idsOf(after), <String>[
        'thinking:m1:0',
        'tool:t1',
        'thinking:m2:0',
        'tool:t2',
        'thinking:m3:0',
      ]);
    });

    test('a message that thinks twice numbers its thinkings', () {
      final Conversation after = applyAll(<SessionEvent>[
        const ThinkingFragment(1, messageId: 'm1', delta: 'first'),
        const MessageFragment(2, messageId: 'm1', delta: 'answer'),
        const ThinkingFragment(3, messageId: 'm1', delta: 'second'),
      ]);

      expect(idsOf(after), <String>['thinking:m1:0', 'message:m1', 'thinking:m1:1']);
    });

    test('a redacted thinking says it existed, with nothing of what was thought', () {
      final Conversation after = const Conversation().apply(
        const MessageFinished(
          1,
          messageId: 'm1',
          blocks: <MessageBlock>[],
          isFromUser: false,
          thoughts: <Thought>[Thought('', isRedacted: true)],
        ),
      );

      expect(after.thinking.single.isRedacted, isTrue);
      expect(after.thinking.single.isComplete, isTrue);
      expect(after.thinking.single.text, isEmpty);
    });

    test('a finished thinking the message already has is not added twice', () {
      final Conversation after = applyAll(<SessionEvent>[
        const MessageFinished(
          1,
          messageId: 'm1',
          blocks: <MessageBlock>[],
          isFromUser: false,
          thoughts: <Thought>[Thought('same')],
        ),
        const MessageFinished(
          2,
          messageId: 'm1',
          blocks: <MessageBlock>[],
          isFromUser: false,
          thoughts: <Thought>[Thought('same')],
        ),
      ]);

      expect(after.thinking, hasLength(1));
    });
  });

  group('the session around the conversation', () {
    test('a session opening means idle, and says where it runs and what it started with', () {
      final Conversation after = const Conversation().apply(
        SessionOpened(
          1,
          'session-1',
          conversation: conversationOf('conv-1'),
          workspacePath: '/home/someone/project',
          model: 'sonnet',
          permissionMode: 'readOnly',
          engine: anEngine,
          capabilities: someCapabilities,
        ),
      );

      expect(after.status, SessionStatus.idle);
      // S-39 · the conversation is its engine and its id, and what the engine can do is kept.
      expect(
        after.facts,
        SessionFacts(
          workspacePath: '/home/someone/project',
          conversation: conversationOf('conv-1'),
          model: 'sonnet',
          permissionMode: 'readOnly',
          engine: anEngine,
          capabilities: someCapabilities,
        ),
      );
    });

    test('an opening that names no engine keeps the engine and capabilities already known', () {
      final Conversation after = applyAll(<SessionEvent>[
        const SessionOpened(1, 'session-1', engine: anEngine, capabilities: someCapabilities),
        const SessionOpened(2, 'session-1'),
      ]);

      expect(after.facts.engine, anEngine);
      expect(after.facts.capabilities, someCapabilities);
    });

    test('an opening that says less keeps what an earlier one said', () {
      final Conversation after = applyAll(<SessionEvent>[
        const SessionOpened(1, 'session-1', model: 'sonnet', workspacePath: '/w'),
        const SessionOpened(2, 'session-1'),
      ]);

      expect(after.facts.model, 'sonnet');
      expect(after.facts.workspacePath, '/w');
    });

    test('plan 32 · S-218 · the run of a workflow that opened it is kept by a later opening', () {
      final Conversation after = applyAll(<SessionEvent>[
        const SessionOpened(1, 'session-1', workflowRunId: 'run-1'),
        const SessionOpened(2, 'session-1'),
      ]);

      expect(after.facts.workflowRunId, 'run-1');
    });

    test('keeps the status, what the last turn cost, and how it ended', () {
      final Conversation after = applyAll(<SessionEvent>[
        const SessionStatusReported(1, SessionStatus.thinking),
        const TurnFinished(2, TurnSummary(turnId: 't', costUsd: '0.1', durationMs: 5)),
        const SessionFinished(3, SessionEnding(reason: SessionCloseReason.completed, at: 'now')),
      ]);

      expect(after.lastTurn?.costUsd, '0.1');
      expect(after.ending?.reason, SessionCloseReason.completed);
      expect(after.status, SessionStatus.closed);
    });

    test('S-38 · the queue grows with prompt.queued and shrinks with prompt.dequeued', () {
      const QueuedPrompt first = QueuedPrompt(queueId: 'q1', promptedBy: 'web', preview: 'a');
      const QueuedPrompt second = QueuedPrompt(queueId: 'q2', promptedBy: 'mobile', preview: 'b');

      final Conversation queued = applyAll(<SessionEvent>[
        const PromptQueued(1, first),
        const PromptQueued(2, second),
        const PromptQueued(3, first),
      ]);

      // Delivered again, it moves to its place at the back rather than appearing twice.
      expect(queued.queue, <QueuedPrompt>[second, first]);
      expect(queued.apply(const PromptDequeued(4, queueId: 'q2')).queue, <QueuedPrompt>[first]);
    });

    test('a session that closes takes its queue with it', () {
      final Conversation after = applyAll(<SessionEvent>[
        const PromptQueued(1, QueuedPrompt(queueId: 'q1', promptedBy: 'web', preview: 'a')),
        const SessionFinished(2, SessionEnding(reason: SessionCloseReason.failed, at: 'now')),
      ]);

      expect(after.queue, isEmpty);
    });

    test('S-79 · an undo is a line where it happened: how many went back, stayed and failed', () {
      final Conversation after = const Conversation(status: SessionStatus.idle).apply(
        const FilesRewound(
          4,
          RewindOutcome(
            promptId: 'p-1',
            reverted: <RevertedFile>[
              RevertedFile(path: 'a.txt', action: RevertAction.restore),
              RevertedFile(path: 'b.txt', action: RevertAction.delete),
            ],
            preserved: <PreservedFile>[
              PreservedFile(path: 'c.txt', reason: PreserveReason.modifiedOutside),
            ],
            failed: <String>['d.txt'],
          ),
        ),
      );

      expect(after.entries.single, const RewoundLine(seq: 4, restored: 2, kept: 1, failed: 1));
      expect(after.lastSeq, 4);
      // A replay of it draws nothing twice.
      expect(after.apply(const FilesRewound(4, RewindOutcome(promptId: 'p-1'))), after);
    });

    test('a pong belongs to the round trip, not to the conversation', () {
      final Conversation after = const Conversation().apply(
        const PongArrived(
          1,
          Pong(
            seq: 1,
            sessionId: 'session-1',
            pingedAt: '2026-09-20T12:00:00.000Z',
            pingCount: 1,
            nonce: 'n-1',
          ),
        ),
      );

      expect(after.isEmpty, isTrue);
      expect(after.lastSeq, 1);
    });
  });

  group('laying the live stream over the history', () {
    const List<SessionEvent> history = <SessionEvent>[
      MessageFinished(
        0,
        messageId: 'h1',
        blocks: <MessageBlock>[TextBlock('what broke?')],
        isFromUser: true,
      ),
      MessageFinished(
        0,
        messageId: 'h2',
        blocks: <MessageBlock>[TextBlock('the build')],
        isFromUser: false,
        thoughts: <Thought>[Thought('look at the log')],
      ),
      ToolInvoked(0, toolUseId: 't1', call: shellLs),
      ToolFinished(0, toolUseId: 't1', status: ToolStatus.succeeded),
    ];

    test('no history leaves the conversation exactly as it was', () {
      final Conversation now = applyAll(<SessionEvent>[
        const MessageFragment(1, messageId: 'm1', delta: 'hi'),
      ]);

      expect(now.withHistory(const <SessionEvent>[]), same(now));
    });

    test('history alone is the whole conversation, in its order, and moves no resume point', () {
      final Conversation shown = const Conversation().withHistory(history);

      expect(idsOf(shown), <String>['message:h1', 'thinking:h2:0', 'message:h2', 'tool:t1']);
      expect(shown.messages.first.isFromUser, isTrue);
      expect(shown.tools.single.status, ToolStatus.succeeded);
      // From the history there is no instant, so no duration — never "0 s" (S-61).
      expect(shown.thinking.single.duration, isNull);
      expect(shown.lastSeq, 0);
      // History says nothing about where the live session is; only the stream does.
      expect(shown.status, SessionStatus.starting);
    });

    test('what is live and new comes after the history, in the order it arrived', () {
      final Conversation shown = applyAll(<SessionEvent>[
        const MessageFinished(
          1,
          messageId: 'n1',
          blocks: <MessageBlock>[TextBlock('fixed')],
          isFromUser: false,
        ),
        const MessageFragment(2, messageId: 'n2', delta: 'and'),
      ]).withHistory(history);

      expect(idsOf(shown).skip(4), <String>['message:n1', 'message:n2']);
    });

    test('S-15 · a live entry with a historical id replaces it in place, never twice', () {
      final Conversation shown = applyAll(<SessionEvent>[
        const MessageFinished(
          7,
          messageId: 'h2',
          blocks: <MessageBlock>[TextBlock('the build, again')],
          isFromUser: false,
        ),
        ToolInvoked(8, toolUseId: 't1', call: shellLs),
      ]).withHistory(history);

      expect(idsOf(shown), <String>['message:h1', 'thinking:h2:0', 'message:h2', 'tool:t1']);
      expect(shown.messages.last.text, 'the build, again');
      // The live tool is re-running: what the stream says now wins over what the transcript said.
      expect(shown.tools.single.status, ToolStatus.running);
    });

    test('a live message still streaming never replaces a historical one that is whole', () {
      final Conversation shown = applyAll(<SessionEvent>[
        const MessageFragment(3, messageId: 'h2', delta: 'the bu'),
      ]).withHistory(history);

      expect(shown.messages.last.text, 'the build');
      expect(shown.messages.last.isComplete, isTrue);
    });

    test('S-21 · status, resume point, queue, facts, last turn and ending stay the live ones', () {
      const TurnSummary turn = TurnSummary(turnId: 'turn-1', costUsd: '0.01', durationMs: 5);
      const SessionEnding ending = SessionEnding(reason: SessionCloseReason.completed, at: 'now');
      final Conversation now = applyAll(<SessionEvent>[
        const SessionOpened(1, 'session-1', model: 'opus'),
        const SessionStatusReported(2, SessionStatus.running),
        const TurnFinished(3, turn),
        const SessionFinished(4, ending),
      ]);

      final Conversation shown = now.withHistory(history);

      expect(shown.status, SessionStatus.closed);
      expect(shown.lastSeq, 4);
      expect(shown.lastTurn, turn);
      expect(shown.ending, ending);
      expect(shown.facts.model, 'opus');
    });

    test('laying it over again changes nothing — a reload is idempotent', () {
      final Conversation now = applyAll(<SessionEvent>[
        const MessageFinished(
          1,
          messageId: 'h2',
          blocks: <MessageBlock>[TextBlock('the build')],
          isFromUser: false,
        ),
      ]);

      expect(now.withHistory(history), now.withHistory(history).withHistory(history));
    });
  });

  test('plan 28 · S-89 · a message that brought no thinking leaves no room for one', () {
    final Conversation conversation = applyAll(<SessionEvent>[
      const MessageFinished(
        1,
        messageId: 'm1',
        blocks: <MessageBlock>[TextBlock('Hi')],
        isFromUser: false,
      ),
    ]);

    expect(conversation.entries.whereType<ThinkingEntry>(), isEmpty);
    expect(conversation.entries, hasLength(1));
  });

  group('what the session cost — S-47', () {
    test('adds each turn once, as decimals', () {
      final Conversation conversation = applyAll(<SessionEvent>[
        const TurnFinished(1, TurnSummary(turnId: 't1', costUsd: '0.1', durationMs: 1)),
        const TurnFinished(2, TurnSummary(turnId: 't2', costUsd: '0.2', durationMs: 1)),
        const TurnFinished(2, TurnSummary(turnId: 't2', costUsd: '0.2', durationMs: 1)),
      ]);

      expect(conversation.turns, hasLength(2));
      // 0.1 + 0.2 as binary floats is 0.30000000000000004.
      expect(conversation.costUsd, '0.3');
    });

    test('nothing ended is no cost, and a whole number has no point', () {
      expect(const Conversation().costUsd, isNull);
      expect(addUsd(<String>['1.50', '2.5']), '4');
    });

    test('plan 28 · S-86 · turns that said no cost are no cost — not zero', () {
      final Conversation conversation = applyAll(<SessionEvent>[
        const TurnFinished(1, TurnSummary(turnId: 't1', durationMs: 1)),
        const TurnFinished(2, TurnSummary(turnId: 't2', durationMs: 1)),
      ]);

      expect(conversation.turns, hasLength(2));
      expect(conversation.costedTurns, isEmpty);
      expect(conversation.costUsd, isNull);
    });

    test('plan 28 · S-87 · a turn that cost zero is a cost of zero', () {
      final Conversation conversation = applyAll(<SessionEvent>[
        const TurnFinished(1, TurnSummary(turnId: 't1', costUsd: '0.000000', durationMs: 1)),
        const TurnFinished(2, TurnSummary(turnId: 't2', durationMs: 1)),
      ]);

      expect(conversation.costedTurns, hasLength(1));
      expect(conversation.costUsd, '0');
    });

    test('keeps what a fraction of a cent carries, and drops what is not money', () {
      expect(addUsd(<String>['0.000001', ' 0.000002 ', 'abc', '-1', '']), '0.000003');
      expect(addUsd(<String>['12']), '12');
    });
  });

  group('the turn that runs — B-18', () {
    test(
      'a turn starting is timed from its status; moving within it keeps the start; ending clears',
      () {
        final Conversation thinking = applyAll(<SessionEvent>[
          const SessionStatusReported(1, SessionStatus.thinking, at: '2026-09-14T12:00:00.000Z'),
        ]);
        expect(thinking.turnStartedAt, '2026-09-14T12:00:00.000Z');

        final Conversation running = thinking.apply(
          const SessionStatusReported(2, SessionStatus.running, at: '2026-09-14T12:00:09.000Z'),
        );
        expect(running.turnStartedAt, '2026-09-14T12:00:00.000Z');

        final Conversation idle = running.apply(const SessionStatusReported(3, SessionStatus.idle));
        expect(idle.turnStartedAt, isNull);
        // Kept through anything else that arrives.
        expect(
          running
              .apply(const TurnFinished(4, TurnSummary(turnId: 't', costUsd: '0', durationMs: 1)))
              .turnStartedAt,
          '2026-09-14T12:00:00.000Z',
        );
      },
    );

    test('a turn the stream did not time has no start', () {
      expect(
        const Conversation()
            .apply(const SessionStatusReported(1, SessionStatus.thinking))
            .turnStartedAt,
        isNull,
      );
    });

    test('S-55 · the tool running is the last of the main conversation not ended', () {
      final Conversation conversation = applyAll(<SessionEvent>[
        ToolInvoked(1, toolUseId: 'a', call: readA),
        const ToolFinished(2, toolUseId: 'a', status: ToolStatus.succeeded),
        ToolInvoked(3, toolUseId: 'b', call: shellLs),
        ToolInvoked(
          4,
          toolUseId: 'c',
          call: aToolCall(
            kind: 'search',
            messageKey: 'sessions.tool.search',
            params: const <String, Object>{'pattern': 'x'},
          ),
          parentToolUseId: 'agent-1',
        ),
      ]);

      expect(conversation.runningTool?.call.kind, 'shell');
      expect(const Conversation().runningTool, isNull);
    });

    test('B-23 · a task call ends like any tool — its row keeps its label', () {
      final Conversation conversation = applyAll(<SessionEvent>[
        ToolInvoked(
          1,
          toolUseId: 'a',
          call: tasksCall('sessions.tool.taskCreate', <String, Object?>{}),
        ),
        const ToolFinished(2, toolUseId: 'a', status: ToolStatus.succeeded),
      ]);

      expect(conversation.tools.single.status, ToolStatus.succeeded);
      expect(conversation.tools.single.call.label.messageKey, 'sessions.tool.taskCreate');
      expect(conversation.tasks, isNull);
    });

    test('S-79 · a partial replay starts with the line that says so', () {
      expect(idsOf(const Conversation.partial()), <String>['gap']);
      expect(const Conversation.partial().isEmpty, isFalse);
    });

    test('S-82 · what a session continues is part of what it said about itself', () {
      final Conversation opened = const Conversation().apply(
        SessionOpened(
          1,
          's-2',
          conversation: conversationOf('c-2'),
          resumedFrom: conversationOf('c-1'),
        ),
      );

      expect(opened.facts.resumedFrom, conversationOf('c-1'));
      expect(opened.apply(const SessionOpened(2, 's-2')).facts.resumedFrom, conversationOf('c-1'));
    });
  });

  group('the identity of a block — plan 22, B-13', () {
    test('S-35 · two thinkings the model did not show in one answer are two', () {
      final Conversation after = applyAll(<SessionEvent>[
        const MessageFinished(
          1,
          messageId: 'm1',
          isFromUser: false,
          thoughts: <Thought>[Thought('', blockId: 'u1:0')],
        ),
        const MessageFinished(
          2,
          messageId: 'm1',
          isFromUser: false,
          thoughts: <Thought>[Thought('', blockId: 'u2:0')],
        ),
      ]);

      expect(after.thinking.map((ThinkingEntry each) => each.blockId), <String>['u1:0', 'u2:0']);
    });

    test('S-36 · the block a page and a follower both delivered is shown once', () {
      const MessageFinished block = MessageFinished(
        0,
        messageId: 'm1',
        blocks: <MessageBlock>[TextBlock('Once.', blockId: 'u1:0')],
        isFromUser: false,
        thoughts: <Thought>[Thought('', blockId: 'u0:0')],
      );
      final Conversation shown = const Conversation().withHistory(<SessionEvent>[block, block]);

      expect(shown.messages.single.blocks, const <MessageBlock>[
        TextBlock('Once.', blockId: 'u1:0'),
      ]);
      expect(shown.thinking, hasLength(1));
    });

    test('S-37 · a block with no identity keeps the old rule', () {
      final Conversation after = applyAll(<SessionEvent>[
        const MessageFinished(
          1,
          messageId: 'm1',
          blocks: <MessageBlock>[TextBlock('Same.')],
          isFromUser: false,
        ),
        const MessageFinished(
          2,
          messageId: 'm1',
          blocks: <MessageBlock>[TextBlock('Same.', blockId: 'u1:0')],
          isFromUser: false,
        ),
        const MessageFinished(
          3,
          messageId: 'm1',
          isFromUser: false,
          thoughts: <Thought>[Thought('t', blockId: 'u2:0')],
        ),
        const MessageFinished(
          4,
          messageId: 'm1',
          isFromUser: false,
          thoughts: <Thought>[Thought('t')],
        ),
      ]);

      expect(after.messages.single.blocks, const <MessageBlock>[TextBlock('Same.')]);
      expect(after.thinking, hasLength(1));
    });

    test('S-38 · a live session joins its history by message, nothing doubled or lost', () {
      final Conversation shown =
          applyAll(<SessionEvent>[
            const MessageFinished(
              5,
              messageId: 'h2',
              blocks: <MessageBlock>[TextBlock('live', blockId: 'u4:0')],
              isFromUser: false,
            ),
          ]).withHistory(const <SessionEvent>[
            MessageFinished(
              0,
              messageId: 'h1',
              blocks: <MessageBlock>[TextBlock('old', blockId: 'u1:0')],
              isFromUser: true,
            ),
            MessageFinished(
              0,
              messageId: 'h2',
              blocks: <MessageBlock>[TextBlock('live', blockId: 'u4:0')],
              isFromUser: false,
            ),
          ]);

      expect(idsOf(shown), <String>['message:h1', 'message:h2']);
      expect(shown.messages.last.blocks, const <MessageBlock>[TextBlock('live', blockId: 'u4:0')]);
    });

    test('S-39 · new entries of an answer already begun fall into it, in order', () {
      final Conversation after = applyAll(<SessionEvent>[
        const MessageFinished(
          1,
          messageId: 'm1',
          blocks: <MessageBlock>[TextBlock('A', blockId: 'u1:0')],
          isFromUser: false,
        ),
        const MessageFinished(
          2,
          messageId: 'm1',
          blocks: <MessageBlock>[TextBlock('B', blockId: 'u2:0')],
          isFromUser: false,
        ),
      ]);

      expect(after.messages.single.text, 'AB');
      expect(after.messages.single.blocks.map((MessageBlock b) => b.blockId), <String>[
        'u1:0',
        'u2:0',
      ]);
    });
  });

  group('plan 28, B-22 · the task list, as the last event left it', () {
    const SessionTask read = SessionTask(id: '1', title: 'Read', status: TaskStatus.completed);
    const SessionTask testing = SessionTask(
      id: '2',
      title: 'Test',
      status: TaskStatus.inProgress,
      activeTitle: 'Testing',
    );
    const SessionTask ship = SessionTask(id: '3', title: 'Ship', status: TaskStatus.pending);

    test('S-66 · no list until one arrives; then each one replaces the one before, whole', () {
      expect(const Conversation().tasks, isNull);

      final Conversation first = applyAll(<SessionEvent>[
        const TasksChanged(1, <SessionTask>[read, testing]),
      ]);
      expect(first.tasks, <SessionTask>[read, testing]);

      final Conversation next = first.apply(const TasksChanged(2, <SessionTask>[ship]));
      expect(next.tasks, <SessionTask>[ship]);

      // Emptied by the agent: a list of nothing, not "no list".
      expect(next.apply(const TasksChanged(3, <SessionTask>[])).tasks, isEmpty);
    });

    test('S-67 · a replay of a list already applied changes nothing', () {
      final Conversation after = applyAll(<SessionEvent>[
        const TasksChanged(1, <SessionTask>[read]),
        const TasksChanged(2, <SessionTask>[read, ship]),
      ]);

      expect(after.apply(const TasksChanged(1, <SessionTask>[read])).tasks, <SessionTask>[
        read,
        ship,
      ]);
      expect(after.apply(const TasksChanged(2, <SessionTask>[read, ship])), after);
    });

    test('the list survives the session moving', () {
      final Conversation after = applyAll(<SessionEvent>[
        const TasksChanged(1, <SessionTask>[testing]),
        const SessionStatusReported(2, SessionStatus.thinking),
        const SessionStatusReported(3, SessionStatus.idle),
      ]);

      expect(after.tasks, <SessionTask>[testing]);
    });

    test(
      'S-67 · the history gives its last list; once the stream sends one, the live one wins',
      () {
        const List<SessionEvent> history = <SessionEvent>[
          TasksChanged(0, <SessionTask>[read]),
          TasksChanged(0, <SessionTask>[read, ship]),
        ];

        expect(const Conversation().withHistory(history).tasks, <SessionTask>[read, ship]);
        expect(
          applyAll(<SessionEvent>[
            const TasksChanged(1, <SessionTask>[testing]),
          ]).withHistory(history).tasks,
          <SessionTask>[testing],
        );
        expect(const Conversation().withHistory(const <SessionEvent>[]).tasks, isNull);
      },
    );

    test('a task is said by its active title while it runs, and by its title otherwise', () {
      expect(testing.shownTitle, 'Testing');
      expect(read.shownTitle, 'Read');
      expect(
        const SessionTask(id: '4', title: 'Lint', status: TaskStatus.inProgress).shownTitle,
        'Lint',
      );
      expect(
        const SessionTask(
          id: '5',
          title: 'Docs',
          status: TaskStatus.pending,
          activeTitle: 'Writing',
        ).shownTitle,
        'Docs',
      );
      expect(
        testing,
        const SessionTask(
          id: '2',
          title: 'Test',
          status: TaskStatus.inProgress,
          activeTitle: 'Testing',
        ),
      );
      expect(testing, isNot(read));
    });
  });

  group('compaction and injected content — plan 27, F6 · B-21', () {
    test('keys a compaction by its compactionId when the backend sends one', () {
      final Conversation state = applyAll(<SessionEvent>[
        const ContextCompacted(1, trigger: 'manual', compactionId: 'cx1'),
      ]);

      expect((state.entries.single as CompactionLine).entryId, 'compaction:cx1');
    });

    test('falls back to seq from a server older than compactionId', () {
      final Conversation state = applyAll(<SessionEvent>[
        const ContextCompacted(7, trigger: 'auto'),
      ]);

      expect((state.entries.single as CompactionLine).entryId, 'compaction:7');
    });

    test("folds a message with injectedKind 'contextSummary' into the compaction it belongs to, "
        'never as a message bubble', () {
      final Conversation state = applyAll(<SessionEvent>[
        const ContextCompacted(1, trigger: 'auto', compactionId: 'cx1'),
        const MessageFinished(
          2,
          messageId: 's1',
          isFromUser: true,
          blocks: <MessageBlock>[TextBlock('what changed')],
          injectedKind: 'contextSummary',
        ),
      ]);

      expect(state.entries, hasLength(1));
      expect((state.entries.single as CompactionLine).summary, 'what changed');
    });

    test("an injected skill body ('instructions') draws its own line, nested under the tool, never "
        'a message bubble', () {
      final Conversation state = applyAll(<SessionEvent>[
        const MessageFinished(
          1,
          messageId: 's1',
          isFromUser: true,
          blocks: <MessageBlock>[TextBlock('be concise')],
          injectedKind: 'instructions',
          injectedName: 'pr-reviewer',
          parentToolUseId: 't1',
        ),
      ]);

      expect(state.entries, hasLength(1));
      expect(
        state.entries.single,
        isA<InjectedLine>()
            .having((InjectedLine l) => l.injectedKind, 'injectedKind', 'instructions')
            .having((InjectedLine l) => l.name, 'name', 'pr-reviewer'),
      );
      expect(state.entriesUnder('t1'), hasLength(1));
    });

    test('a commandExpansion message still shows as the person’s own prompt', () {
      final Conversation state = applyAll(<SessionEvent>[
        const MessageFinished(
          1,
          messageId: 's1',
          isFromUser: true,
          blocks: <MessageBlock>[TextBlock('/review args')],
          injectedKind: 'commandExpansion',
        ),
      ]);

      expect(state.messages, hasLength(1));
      expect(state.messages.single.text, '/review args');
    });
  });

  group('session.notice — plan 27, F6 · B-19', () {
    const SessionNotice base = SessionNotice(
      1,
      noticeId: 'n1',
      kind: 'command.output',
      level: NoticeLevel.info,
      text: 'README.md',
    );

    test('reads a known kind into its own entry, keyed by noticeId, not seq — S-72', () {
      final Conversation state = applyAll(<SessionEvent>[base]);

      expect(idsOf(state), <String>['notice:n1']);
      expect(
        state.entries.single,
        isA<NoticeLine>()
            .having((NoticeLine n) => n.kind, 'kind', 'command.output')
            .having((NoticeLine n) => n.reason, 'reason', isNull)
            .having((NoticeLine n) => n.text, 'text', 'README.md'),
      );
    });

    test('replaces rather than duplicates the same notice delivered twice — S-77', () {
      final Conversation state = applyAll(<SessionEvent>[
        base,
        const SessionNotice(2, noticeId: 'n1', kind: 'command.output', level: NoticeLevel.info),
      ]);

      expect(state.entries, hasLength(1));
    });

    test('nests under its subagent by parentToolUseId — S-75', () {
      final Conversation state = applyAll(<SessionEvent>[
        const SessionNotice(
          1,
          noticeId: 'n1',
          kind: 'agent.info',
          level: NoticeLevel.warning,
          parentToolUseId: 't1',
          text: 'a subagent said something',
        ),
      ]);

      expect(state.entriesUnder('t1'), hasLength(1));
      expect(state.entriesUnder(null), isEmpty);
    });

    test('reads a kind this build has no line for as unknown, named by origin.native — U-11', () {
      final Conversation state = applyAll(<SessionEvent>[
        const SessionNotice(
          1,
          noticeId: 'n1',
          kind: 'a.future.kind',
          level: NoticeLevel.notice,
          text: 'details',
          originNative: 'system:future_thing',
        ),
      ]);

      final NoticeLine line = state.entries.single as NoticeLine;
      expect(line.detail, 'system:future_thing');
      expect(line.text, 'details');
    });

    test('collapses an unknown kind repeated in a row into one line with a counter, but not across '
        'a gap — S-86, S-87, D-12', () {
      final Conversation ten = applyAll(<SessionEvent>[
        for (int i = 1; i <= 10; i++)
          SessionNotice(
            i,
            noticeId: 'u$i',
            kind: 'unknown',
            level: NoticeLevel.notice,
            text: 'same',
          ),
      ]);

      expect(ten.entries, hasLength(1));
      expect((ten.entries.single as NoticeLine).count, 10);

      final Conversation interleaved = applyAll(<SessionEvent>[
        const SessionNotice(
          1,
          noticeId: 'a1',
          kind: 'unknown',
          level: NoticeLevel.notice,
          text: 'A',
        ),
        const SessionNotice(
          2,
          noticeId: 'b1',
          kind: 'unknown',
          level: NoticeLevel.notice,
          text: 'B',
        ),
        const SessionNotice(
          3,
          noticeId: 'a2',
          kind: 'unknown',
          level: NoticeLevel.notice,
          text: 'A',
        ),
      ]);

      expect(interleaved.entries, hasLength(3));
      expect(
        interleaved.entries.every((ConversationEntry e) => (e as NoticeLine).count == 1),
        isTrue,
      );
    });
  });

  group(
    'the generic line in place of something this build could not read — plan 27, F6 · B-20',
    () {
      test('shows the generic line for an unknown type only once per type, ever — U-06, D-02', () {
        final Conversation state = applyAll(<SessionEvent>[
          const GenericSessionEvent(
            1,
            reason: GenericReason.unknownEvent,
            id: 'unknown-event:session.inventedByAFutureBuild',
            detail: 'session.inventedByAFutureBuild',
          ),
          const GenericSessionEvent(
            2,
            reason: GenericReason.unknownEvent,
            id: 'unknown-event:session.inventedByAFutureBuild',
            detail: 'session.inventedByAFutureBuild',
          ),
        ]);

        expect(state.entries, hasLength(1));
      });

      test('leaves the session where it was when a status value is not recognised — U-07', () {
        final Conversation started = applyAll(<SessionEvent>[
          const SessionStatusReported(1, SessionStatus.thinking),
        ]);
        final Conversation state = started.apply(
          const GenericSessionEvent(
            2,
            reason: GenericReason.unknownValue,
            id: 'unknown-value:session.statusChanged:status',
            detail: 'napping',
          ),
        );

        expect(state.status, SessionStatus.thinking);
        expect(state.entries, hasLength(1));
        expect((state.entries.single as NoticeLine).reason, GenericReason.unknownValue);
      });

      test('a malformed event still moves the resume point, and draws the line once — U-09', () {
        final Conversation state = applyAll(<SessionEvent>[
          const GenericSessionEvent(
            5,
            reason: GenericReason.malformed,
            id: 'malformed:tool.started',
          ),
        ]);

        expect(state.lastSeq, 5);
        expect(state.entries, hasLength(1));
      });
    },
  );

  group('turn error and the notice around it — plan 27, F6 · B-23', () {
    test('a turn that did not complete keeps its entry, in an error state — S-97', () {
      final Conversation state = applyAll(<SessionEvent>[
        const TurnFinished(
          1,
          TurnSummary(turnId: 't1', durationMs: 1, outcome: TurnOutcome.failed),
        ),
      ]);

      expect(state.entries, hasLength(1));
      expect(state.turns.single.outcome, TurnOutcome.failed);
    });

    test('the turn.failed notice lands right after the turn, as its own entry — S-97', () {
      final Conversation state = applyAll(<SessionEvent>[
        const TurnFinished(
          1,
          TurnSummary(turnId: 't1', durationMs: 1, outcome: TurnOutcome.failed),
        ),
        const SessionNotice(
          2,
          noticeId: 'n1',
          kind: 'turn.failed',
          level: NoticeLevel.error,
          text: 'boom',
        ),
      ]);

      expect(state.entries, hasLength(2));
      expect(state.entries[0], isA<TurnSummary>());
      expect(state.entries[1], isA<NoticeLine>());
    });

    test('a notice arriving between two fragments of the same message does not split the answer '
        'in two — S-101', () {
      final Conversation state = applyAll(<SessionEvent>[
        const MessageFragment(1, messageId: 'm1', delta: 'Hello'),
        const SessionNotice(
          2,
          noticeId: 'n1',
          kind: 'agent.info',
          level: NoticeLevel.info,
          text: 'thinking out loud',
        ),
        const MessageFragment(3, messageId: 'm1', delta: ', world'),
      ]);

      expect(state.messages, hasLength(1));
      expect(state.messages.single.text, 'Hello, world');
      expect(state.entries, hasLength(2));
      expect(state.entries[0], isA<StreamMessage>());
      expect(state.entries[1], isA<NoticeLine>());
    });
  });
}
