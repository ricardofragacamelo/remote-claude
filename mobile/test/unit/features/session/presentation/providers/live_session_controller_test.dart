/// The session on screen: what it attaches to, what it sends, what it lets go of — and the
/// history it reads when the stream alone cannot say everything.
library;

import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/core/conversation/conversation_key.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/features/session/domain/entities/conversation.dart';
import 'package:remote_claude/features/session/domain/entities/history_page.dart';
import 'package:remote_claude/features/session/domain/entities/session_update.dart';
import 'package:remote_claude/features/session/domain/repositories/history_repository.dart';
import 'package:remote_claude/features/session/domain/repositories/session_repository.dart';
import 'package:remote_claude/features/session/presentation/providers/first_prompts.dart';
import 'package:remote_claude/features/session/presentation/providers/live_session_controller.dart';
import 'package:remote_claude/features/session/presentation/providers/open_sessions.dart';
import 'package:remote_claude/features/session/session_providers.dart';

import '../../../../../support/builders/conversations.dart';
import '../../../../../support/builders/frames.dart';
import '../../../../../support/fakes/fake_history_repository.dart';
import '../../../../../support/fakes/fake_session_repository.dart';

const Failure unavailable = ServerFailure(
  code: 'AGENT_UNAVAILABLE',
  messageKey: 'transcript.error.agentUnavailable',
  params: <String, String>{'engine': anEngine},
  traceId: 'trace-9',
);

/// A page of history holding one question and its answer.
HistoryPage pageOf(String conversationId) => HistoryPage(
  conversation: conversationOf(conversationId),
  workspacePath: '/home/someone/project',
  events: historyOf(<String>[
    messageCompleted(messageId: 'h1', text: 'what broke?', role: 'user', seq: 1),
    messageCompleted(messageId: 'h2', text: 'the build', seq: 2),
  ]),
);

void main() {
  late FakeSessionRepository repository;
  late FakeHistoryRepository history;

  ProviderContainer build() {
    repository = FakeSessionRepository();
    history = FakeHistoryRepository();

    final ProviderContainer container = ProviderContainer(
      overrides: <Override>[
        sessionRepositoryProvider.overrideWithValue(repository as SessionRepository),
        historyRepositoryProvider.overrideWithValue(history as HistoryRepository),
      ],
    );

    addTearDown(() async {
      container.dispose();
      await repository.dispose();
    });

    return container;
  }

  Future<void> settle() => Future<void>.delayed(Duration.zero);

  /// Holds the provider alive for the length of a test.
  ///
  /// An `@riverpod` notifier is disposed as soon as nothing is listening, so a test that only
  /// `read`s it would build a new one for every assertion — and would prove nothing about the
  /// state accumulating across events.
  void hold(ProviderContainer container, String sessionId) {
    final ProviderSubscription<LiveSession> subscription = container.listen(
      liveSessionControllerProvider(sessionId),
      (LiveSession? previous, LiveSession next) {},
    );
    addTearDown(subscription.close);
  }

  LiveSession read(ProviderContainer container) =>
      container.read(liveSessionControllerProvider('session-1'));

  List<String> texts(ProviderContainer container) => read(
    container,
  ).conversation.messages.map((StreamMessage message) => message.text).toList(growable: false);

  test('attaches to the session in the route as soon as it is watched', () {
    final ProviderContainer container = build();

    hold(container, 'session-1');

    expect(repository.followed, <String>['session-1']);
  });

  test('the resume point is this screen’s own progress, read at attach time', () async {
    final ProviderContainer container = build();
    hold(container, 'session-1');

    repository.emit(arrivalOf(messageDelta(messageId: 'm1', delta: 'hi', seq: 7)));
    await settle();

    // Read through the callback the attach captured, which is what a reconnection uses.
    expect(repository.lastSeq!(), 7);
  });

  test('S-36 · leaving the screen detaches', () async {
    final ProviderContainer container = build();
    final ProviderSubscription<LiveSession> subscription = container.listen(
      liveSessionControllerProvider('session-1'),
      (LiveSession? previous, LiveSession next) {},
    );

    subscription.close();
    container.invalidate(liveSessionControllerProvider('session-1'));
    await settle();

    // Without it, moving between sessions piles up subscriptions and the screen starts
    // processing events for a session it no longer shows.
    expect(repository.unfollows, greaterThan(0));
  });

  // Plan 10, F9 · S-172: several sessions are followed at once, and each screen keeps its own.
  test('S-172 · what another session says, and its gap, leave this one as it was', () async {
    final ProviderContainer container = build();
    hold(container, 'session-1');

    repository.emit(arrivalOf(messageDelta(messageId: 'm1', delta: 'mine', seq: 1)));
    repository.emit(
      arrivalOf(messageDelta(messageId: 'm2', delta: 'theirs', seq: 1, sessionId: 'session-2')),
    );
    await settle();
    expect(read(container).conversation.messages, hasLength(1));

    repository.emit(const StreamGap(sessionId: 'session-2'));
    await settle();
    expect(read(container).conversation.messages, hasLength(1));

    repository.emit(const StreamGap(sessionId: 'session-1'));
    await settle();
    expect(read(container).conversation.messages, isEmpty);
  });

  // Plan 10, F9 · S-165: open in the app, a session stays followed with another one on screen.
  group('open in the app', () {
    test(
      'S-165 · leaving its screen keeps it followed; closing it in the app lets it go',
      () async {
        final ProviderContainer container = build();
        container.read(openSessionsProvider.notifier).open('/w/a', 'session-1');
        final ProviderSubscription<LiveSession> screen = container.listen(
          liveSessionControllerProvider('session-1'),
          (LiveSession? previous, LiveSession next) {},
        );

        screen.close();
        await settle();
        expect(repository.unfollows, 0);

        // Still applying what arrives, with nobody looking.
        repository.emit(arrivalOf(messageDelta(messageId: 'm1', delta: 'later', seq: 1)));
        await settle();
        expect(read(container).conversation.messages, hasLength(1));

        container.read(openSessionsProvider.notifier).close('session-1');
        await settle();
        expect(repository.unfollows, 1);
      },
    );

    // S-166 · an ended session stays in the list, ended, until it is closed in the app.
    test('S-166 · a session that ends stays open in the app', () async {
      final ProviderContainer container = build();
      container.read(openSessionsProvider.notifier).open('/w/a', 'session-1');
      hold(container, 'session-1');

      repository.emit(arrivalOf(sessionStatusChanged(status: 'closed', seq: 1)));
      await settle();

      expect(container.read(openSessionsProvider.notifier).contains('session-1'), isTrue);
    });
  });

  test('S-29 · a gap clears everything rather than stitching the hole', () async {
    final ProviderContainer container = build();
    hold(container, 'session-1');

    repository.emit(arrivalOf(messageDelta(messageId: 'm1', delta: 'before', seq: 1)));
    await settle();
    expect(read(container).conversation.messages, hasLength(1));

    repository.emit(const StreamGap());
    await settle();

    final LiveSession after = read(container);
    expect(after.conversation.messages, isEmpty);
    expect(after.conversation.lastSeq, 0);
    // A stream that is not a conversation has nothing to reload from, and asks for nothing.
    expect(history.reads, isEmpty);
    expect(after.isLoadingHistory, isFalse);
  });

  test(
    'S-79 · a gap with no conversation to read starts again with the line that says so',
    () async {
      final ProviderContainer container = build();
      hold(container, 'session-1');

      repository.emit(arrivalOf(messageDelta(messageId: 'm1', delta: 'before', seq: 1)));
      repository.emit(const StreamGap());
      await settle();

      expect(read(container).conversation.entries, <ConversationEntry>[const ReplayGapLine()]);
    },
  );

  group('the fork the CLI refused — S-82', () {
    const Failure rejected = ServerFailure(
      code: 'SESSION_FORK_REJECTED',
      messageKey: 'session.error.forkRejected',
      traceId: 'trace-f',
    );

    test('this session’s is kept to say, and the person closing it forgets it', () async {
      final ProviderContainer container = build();
      hold(container, 'session-1');

      repository.emit(const SessionFailed(rejected, sessionId: 'session-1'));
      await settle();
      expect(read(container).forkRejection, rejected);

      container.read(liveSessionControllerProvider('session-1').notifier).dismissFailures();
      expect(read(container).forkRejection, isNull);
    });

    test('another session’s, or any other failure, is not this screen’s', () async {
      final ProviderContainer container = build();
      hold(container, 'session-1');

      repository
        ..emit(const SessionFailed(rejected, sessionId: 'session-2'))
        ..emit(const SessionFailed(unavailable, sessionId: 'session-1'))
        ..emit(const SessionFailed(rejected));
      await settle();

      expect(read(container).forkRejection, isNull);
    });
  });

  test('applies the stream in order, and shows a tool with its command', () async {
    final ProviderContainer container = build();
    hold(container, 'session-1');

    repository.emit(arrivalOf(sessionStarted(sessionId: 'session-1')));
    repository.emit(arrivalOf(messageDelta(messageId: 'm1', delta: 'Hel', seq: 2)));
    repository.emit(arrivalOf(messageDelta(messageId: 'm1', delta: 'lo', seq: 3)));
    repository.emit(arrivalOf(toolStarted(toolUseId: 't1', seq: 4)));
    await settle();

    final Conversation state = read(container).conversation;

    expect(state.status, SessionStatus.idle);
    expect(state.messages.single.text, 'Hello');
    expect(state.tools.single.call.subject.command, 'ls');
    // A fresh session continues nothing, so there is no history to read.
    expect(history.reads, isEmpty);
  });

  test(
    'S-39 · the session keeps its conversation, its engine and what the engine can do',
    () async {
      final ProviderContainer container = build();
      hold(container, 'session-1');

      repository.emit(
        arrivalOf(
          sessionStarted(
            sessionId: 'session-1',
            conversation: 'conv-2',
            engine: anEngine,
            capabilities: capabilitiesJson(),
          ),
        ),
      );
      await settle();

      final SessionFacts facts = read(container).conversation.facts;
      expect(facts.conversation, conversationOf('conv-2'));
      expect(facts.engine, anEngine);
      expect(facts.capabilities, someCapabilities);
    },
  );

  test('a gap keeps what the engine of the session can do — the session is the same', () async {
    final ProviderContainer container = build();
    hold(container, 'session-1');

    repository.emit(
      arrivalOf(
        sessionStarted(
          sessionId: 'session-1',
          engine: anEngine,
          capabilities: capabilitiesJson(),
          model: 'model-a',
          workflowRunId: 'run-1',
        ),
      ),
    );
    await settle();
    expect(read(container).conversation.facts.workflowRunId, 'run-1');
    repository.emit(const StreamGap());
    await settle();

    final SessionFacts facts = read(container).conversation.facts;
    expect(facts.engine, anEngine);
    expect(facts.capabilities, someCapabilities);
    // And the run of a workflow that opened it stays its run (plan 32, S-218).
    expect(facts.workflowRunId, 'run-1');
    // Everything else the opening said went with the buffer.
    expect(facts.model, isNull);
  });

  test('S-66 · the task list is the last one the stream sent, replayed or not', () async {
    final ProviderContainer container = build();
    hold(container, 'session-1');

    repository.emit(
      arrivalOf(sessionTasksChanged(seq: 1, tasks: <Map<String, Object?>>[taskJson('1', 'Read')])),
    );
    repository.emit(
      arrivalOf(
        sessionTasksChanged(
          seq: 2,
          tasks: <Map<String, Object?>>[
            taskJson('1', 'Read', status: 'completed'),
            taskJson('2', 'Ship'),
          ],
        ),
      ),
    );
    // The replay of the first, after a reconnection: below the resume point, and dropped.
    repository.emit(
      arrivalOf(sessionTasksChanged(seq: 1, tasks: <Map<String, Object?>>[taskJson('1', 'Read')])),
    );
    await settle();

    expect(read(container).conversation.tasks, const <SessionTask>[
      SessionTask(id: '1', title: 'Read', status: TaskStatus.completed),
      SessionTask(id: '2', title: 'Ship', status: TaskStatus.pending),
    ]);
  });

  group('B-11 · a session that continues a conversation', () {
    test('reads what was said before from the conversation it continues', () async {
      final ProviderContainer container = build();
      hold(container, 'session-1');
      history.answer(pageOf('conv-1'));

      repository.emit(
        arrivalOf(
          sessionStarted(sessionId: 'session-1', conversation: 'conv-2', resumedFrom: 'conv-1'),
        ),
      );
      await settle();

      expect(history.reads, <(ConversationKey, String?)>[(conversationOf('conv-1'), null)]);
      expect(texts(container), <String>['what broke?', 'the build']);
    });

    test('S-21 · the history never moves the resume point, and live comes after it', () async {
      final ProviderContainer container = build();
      hold(container, 'session-1');
      history.answer(pageOf('conv-1'));

      repository.emit(arrivalOf(sessionStarted(sessionId: 'session-1', resumedFrom: 'conv-1')));
      await settle();
      repository.emit(arrivalOf(messageCompleted(messageId: 'n1', text: 'fixed it', seq: 2)));
      await settle();

      // The resumed session numbers its own events from one; the history has no `seq` at all.
      expect(read(container).conversation.lastSeq, 2);
      expect(repository.lastSeq!(), 2);
      expect(texts(container), <String>['what broke?', 'the build', 'fixed it']);
    });

    test('a replay of the opening asks for the history once, not twice', () async {
      final ProviderContainer container = build();
      hold(container, 'session-1');

      final String opened = sessionStarted(sessionId: 'session-1', resumedFrom: 'conv-1');
      repository
        ..emit(arrivalOf(opened))
        ..emit(arrivalOf(opened));
      await settle();

      expect(history.reads, hasLength(1));
    });

    test('says it is reading while the history is on its way', () async {
      final ProviderContainer container = build();
      hold(container, 'session-1');
      history.gate = Completer<void>();

      repository.emit(arrivalOf(sessionStarted(sessionId: 'session-1', resumedFrom: 'conv-1')));
      await settle();
      expect(read(container).isLoadingHistory, isTrue);

      history.gate!.complete();
      await settle();
      expect(read(container).isLoadingHistory, isFalse);
    });
  });

  group('S-14 · a gap reloads the history of the conversation the ack named', () {
    test('clears the stream, then shows the tail of that conversation', () async {
      final ProviderContainer container = build();
      hold(container, 'session-1');
      history.answer(pageOf('conv-7'));

      repository.emit(arrivalOf(messageDelta(messageId: 'm1', delta: 'stale', seq: 40)));
      await settle();
      repository.emit(StreamGap(conversation: conversationOf('conv-7')));
      await settle();

      expect(history.reads, <(ConversationKey, String?)>[(conversationOf('conv-7'), null)]);
      expect(texts(container), <String>['what broke?', 'the build']);
      expect(read(container).conversation.lastSeq, 0);
    });

    test('S-15 · the replay arriving while the history loads never duplicates a message', () async {
      final ProviderContainer container = build();
      hold(container, 'session-1');
      history
        ..answer(pageOf('conv-7'))
        ..gate = Completer<void>();

      repository.emit(StreamGap(conversation: conversationOf('conv-7')));
      await settle();
      // What the buffer still had, replayed while the transcript is being read — and the
      // transcript holds the same answer, under the same id.
      repository
        ..emit(arrivalOf(messageCompleted(messageId: 'h2', text: 'the build', seq: 30)))
        ..emit(arrivalOf(messageCompleted(messageId: 'n1', text: 'and now?', seq: 31)));
      await settle();
      history.gate!.complete();
      await settle();

      expect(texts(container), <String>['what broke?', 'the build', 'and now?']);
    });

    test('an answer that arrives after a newer gap is dropped', () async {
      final ProviderContainer container = build();
      hold(container, 'session-1');
      history
        ..answer(pageOf('conv-7'))
        ..gate = Completer<void>();

      repository.emit(StreamGap(conversation: conversationOf('conv-7')));
      await settle();
      repository.emit(const StreamGap());
      await settle();
      history.gate!.complete();
      await settle();

      // The second gap made the first reading pointless; showing it would stitch two states.
      expect(read(container).conversation.messages, isEmpty);
      expect(read(container).isLoadingHistory, isFalse);
    });
  });

  group('S-17 · a history that could not be read', () {
    test('says why, and reads it again on retry', () async {
      final ProviderContainer container = build();
      hold(container, 'session-1');
      history
        ..answer(pageOf('conv-7'))
        ..failure = unavailable;

      repository.emit(StreamGap(conversation: conversationOf('conv-7')));
      await settle();

      expect(read(container).historyFailure, unavailable);
      expect(read(container).isLoadingHistory, isFalse);

      history.failure = null;
      await container.read(liveSessionControllerProvider('session-1').notifier).retryHistory();

      expect(read(container).historyFailure, isNull);
      expect(texts(container), <String>['what broke?', 'the build']);
      expect(history.reads, hasLength(2));
    });

    test('something that is not a failure is still said as one', () async {
      final ProviderContainer container = build();
      hold(container, 'session-1');
      history.failure = StateError('not a failure');

      repository.emit(StreamGap(conversation: conversationOf('conv-7')));
      await settle();

      expect(read(container).historyFailure, isA<UnexpectedFailure>());
    });

    test('a retry with nowhere to read from reads nothing', () async {
      final ProviderContainer container = build();
      hold(container, 'session-1');

      await container.read(liveSessionControllerProvider('session-1').notifier).retryHistory();

      expect(history.reads, isEmpty);
    });

    test('a screen that left before the answer came is not written to', () async {
      final ProviderContainer container = build();
      final ProviderSubscription<LiveSession> subscription = container.listen(
        liveSessionControllerProvider('session-1'),
        (LiveSession? previous, LiveSession next) {},
      );
      history.gate = Completer<void>();

      repository.emit(StreamGap(conversation: conversationOf('conv-7')));
      await settle();
      subscription.close();
      container.invalidate(liveSessionControllerProvider('session-1'));
      await settle();

      history.gate!.complete();
      await settle();

      expect(history.reads, hasLength(1));
    });
  });

  test('answers to other screens’ commands change nothing here', () async {
    final ProviderContainer container = build();
    hold(container, 'session-1');
    final LiveSession before = read(container);

    repository
      ..emit(SessionJoined(sessionId: 'session-9', conversation: conversationOf('conv-9')))
      ..emit(const CommandRefused(commandId: 'command-1', failure: unavailable))
      ..emit(const SessionFailed(unavailable));
    await settle();

    expect(read(container), before);
  });

  group('S-34 · a prompt the server refused', () {
    const Failure unknownCommand = ServerFailure(
      code: 'INVALID_INPUT',
      messageKey: 'session.error.unknownCommand',
      traceId: 'trace-3',
      params: <String, String>{'command': '/heapdumb'},
    );

    test('is recognised by the id it left with, and said beside the composer', () async {
      final ProviderContainer container = build();
      hold(container, 'session-1');

      container.read(liveSessionControllerProvider('session-1').notifier).prompt('/heapdumb');
      repository.emit(const CommandRefused(commandId: 'command-1', failure: unknownCommand));
      await settle();

      expect(read(container).promptFailure, unknownCommand);
    });

    test('a refusal of somebody else’s command is not this prompt’s', () async {
      final ProviderContainer container = build();
      hold(container, 'session-1');

      container.read(liveSessionControllerProvider('session-1').notifier).prompt('/init');
      repository.emit(const CommandRefused(commandId: 'command-7', failure: unknownCommand));
      await settle();

      expect(read(container).promptFailure, isNull);
    });

    test('is forgotten by the next prompt', () async {
      final ProviderContainer container = build();
      hold(container, 'session-1');
      final LiveSessionController controller = container.read(
        liveSessionControllerProvider('session-1').notifier,
      );

      controller.prompt('/heapdumb');
      repository.emit(const CommandRefused(commandId: 'command-1', failure: unknownCommand));
      await settle();
      controller.prompt('/init');

      expect(read(container).promptFailure, isNull);
    });
  });

  group('the commands', () {
    test('each one names the session in the route', () {
      final ProviderContainer container = build();
      hold(container, 'session-1');

      final LiveSessionController controller = container.read(
        liveSessionControllerProvider('session-1').notifier,
      );

      expect(controller.prompt('do the thing'), isTrue);
      expect(controller.interrupt(), isTrue);
      expect(controller.close(), isTrue);

      expect(repository.commands.map(((String, Map<String, Object?>) c) => c.$1), <String>[
        'session.prompt',
        'session.interrupt',
        'session.close',
      ]);
      expect(
        repository.commands.first.$2,
        equals(<String, Object?>{'sessionId': 'session-1', 'text': 'do the thing'}),
      );
    });

    test('S-49 · ending it twice sends one close', () {
      final ProviderContainer container = build();
      hold(container, 'session-1');
      final LiveSessionController controller = container.read(
        liveSessionControllerProvider('session-1').notifier,
      );

      expect(controller.close(), isTrue);
      expect(controller.close(), isFalse);

      expect(repository.commands.map(((String, Map<String, Object?>) c) => c.$1), <String>[
        'session.close',
      ]);
    });

    test('S-52 · a session that already ended is not ended again', () async {
      final ProviderContainer container = build();
      hold(container, 'session-1');
      repository.emit(arrivalOf(sessionClosed(seq: 1)));
      await pumpEventQueue();

      expect(container.read(liveSessionControllerProvider('session-1').notifier).close(), isFalse);
      expect(repository.commands, isEmpty);
    });

    test('a close the socket could not send can be asked again', () {
      final ProviderContainer container = build();
      hold(container, 'session-1');
      final LiveSessionController controller = container.read(
        liveSessionControllerProvider('session-1').notifier,
      );
      repository.accepts = false;

      expect(controller.close(), isFalse);
      repository.accepts = true;
      expect(controller.close(), isTrue);
    });

    test('S-76 · a socket that is not ready sends nothing, and says so', () {
      final ProviderContainer container = build();
      hold(container, 'session-1');
      repository.accepts = false;

      // The screen keeps the text instead of clearing a composer whose prompt went nowhere.
      expect(
        container.read(liveSessionControllerProvider('session-1').notifier).prompt('lost'),
        isFalse,
      );
    });
  });

  group('plan 10 · what the composer asks of the session', () {
    const Failure refused = ServerFailure(
      code: 'INVALID_INPUT',
      messageKey: 'common.error.invalidInput',
      traceId: 'trace-4',
    );
    const Failure started = ServerFailure(
      code: 'CONFLICT',
      messageKey: 'session.error.queuedPromptStarted',
      traceId: 'trace-5',
    );

    LiveSessionController controllerOf(ProviderContainer container) =>
        container.read(liveSessionControllerProvider('session-1').notifier);

    test(
      'the model and the mode are where the session started, until this screen changes them',
      () async {
        final ProviderContainer container = build();
        hold(container, 'session-1');

        repository.emit(
          arrivalOf(
            sessionStarted(sessionId: 'session-1', model: 'sonnet', permissionMode: 'readOnly'),
          ),
        );
        await settle();

        expect(read(container).model, 'sonnet');
        expect(read(container).permissionMode, 'readOnly');
      },
    );

    test('S-32 · a change shows at once, and stops being pending when it is accepted', () async {
      final ProviderContainer container = build();
      hold(container, 'session-1');

      controllerOf(container).setModel('opus');

      expect(read(container).model, 'opus');
      expect(read(container).isChoosing, isTrue);
      expect(repository.commands.single.$1, 'session.setModel');

      repository.emit(const CommandAccepted('command-1'));
      await settle();

      expect(read(container).isChoosing, isFalse);
      expect(read(container).model, 'opus');
    });

    test('S-32 · a refusal puts the chip back, and says why', () async {
      final ProviderContainer container = build();
      hold(container, 'session-1');
      repository.emit(arrivalOf(sessionStarted(sessionId: 'session-1', permissionMode: 'ask')));
      await settle();

      controllerOf(container).setPermissionMode('acceptEdits');
      expect(read(container).permissionMode, 'acceptEdits');

      repository.emit(const CommandRefused(commandId: 'command-1', failure: refused));
      await settle();

      expect(read(container).permissionMode, 'ask');
      expect(read(container).choiceFailure, refused);
      expect(read(container).isChoosing, isFalse);
    });

    test(
      'plan 23 · S-84 · Permitir tudo is sent as it is, and switching away sends the next mode',
      () async {
        final ProviderContainer container = build();
        hold(container, 'session-1');
        repository.emit(arrivalOf(sessionStarted(sessionId: 'session-1', permissionMode: 'ask')));
        await settle();

        controllerOf(container).setPermissionMode('allowAll');
        expect(repository.commands.last.$1, 'session.setPermissionMode');
        expect(repository.commands.last.$2, <String, Object?>{
          'sessionId': 'session-1',
          'mode': 'allowAll',
        });
        repository.emit(const CommandAccepted('command-1'));
        await settle();
        expect(read(container).permissionMode, 'allowAll');

        controllerOf(container).setPermissionMode('ask');
        expect(repository.commands.last.$2, <String, Object?>{
          'sessionId': 'session-1',
          'mode': 'ask',
        });
      },
    );

    test('plan 23 · S-86 · a session that started in Permitir tudo says so', () async {
      final ProviderContainer container = build();
      hold(container, 'session-1');
      repository.emit(
        arrivalOf(sessionStarted(sessionId: 'session-1', permissionMode: 'allowAll')),
      );
      await settle();

      expect(read(container).permissionMode, 'allowAll');
    });

    test('S-35 · a second change while one is pending sends nothing', () {
      final ProviderContainer container = build();
      hold(container, 'session-1');

      controllerOf(container)
        ..setModel('opus')
        ..setModel('haiku')
        ..setPermissionMode('readOnly');

      expect(repository.commands, hasLength(1));
      expect(read(container).model, 'opus');
    });

    test('a change that could not leave changes nothing', () {
      final ProviderContainer container = build();
      hold(container, 'session-1');
      repository.accepts = false;

      controllerOf(container).setModel('opus');

      expect(read(container).model, isNull);
      expect(read(container).isChoosing, isFalse);
    });

    test('an acceptance of another command leaves the change pending', () async {
      final ProviderContainer container = build();
      hold(container, 'session-1');

      controllerOf(container).setModel('opus');
      repository.emit(const CommandAccepted('command-9'));
      await settle();

      expect(read(container).isChoosing, isTrue);
    });

    test('S-39 · taking a prompt out of the queue twice sends one cancel', () async {
      final ProviderContainer container = build();
      hold(container, 'session-1');
      repository.emit(arrivalOf(promptQueued(queueId: 'q-1', seq: 2)));
      await settle();

      controllerOf(container)
        ..cancelQueued('q-1')
        ..cancelQueued('q-1');

      expect(repository.commands.single.$2, <String, Object?>{
        'sessionId': 'session-1',
        'queueId': 'q-1',
      });

      repository.emit(arrivalOf(promptDequeued(queueId: 'q-1', seq: 3, reason: 'cancelled')));
      await settle();

      expect(read(container).conversation.queue, isEmpty);
    });

    test(
      'S-40 · a prompt that already started: the refusal, translated, and the row leaves',
      () async {
        final ProviderContainer container = build();
        hold(container, 'session-1');
        repository.emit(arrivalOf(promptQueued(queueId: 'q-1', seq: 2)));
        await settle();

        controllerOf(container).cancelQueued('q-1');
        repository.emit(const CommandRefused(commandId: 'command-1', failure: started));
        await settle();

        expect(read(container).queueFailure, started);
        expect(read(container).conversation.queue, isEmpty);

        // The stream says so too, later; nothing comes back.
        repository.emit(arrivalOf(promptDequeued(queueId: 'q-1', seq: 3)));
        await settle();
        expect(read(container).conversation.queue, isEmpty);

        controllerOf(container).dismissFailures();
        expect(read(container).queueFailure, isNull);
      },
    );

    test('a cancel that could not leave can be asked again', () async {
      final ProviderContainer container = build();
      hold(container, 'session-1');
      repository.accepts = false;

      controllerOf(container).cancelQueued('q-1');
      repository.accepts = true;
      controllerOf(container).cancelQueued('q-1');

      expect(repository.commands, hasLength(2));
    });

    test(
      'S-28 · two taps on stop interrupt once, and the next turn can be stopped again',
      () async {
        final ProviderContainer container = build();
        hold(container, 'session-1');
        repository.emit(arrivalOf(sessionStatusChanged(status: 'running', seq: 1)));
        await settle();

        controllerOf(container)
          ..interrupt()
          ..interrupt();

        expect(repository.commands.single.$1, 'session.interrupt');
        expect(read(container).isInterrupting, isTrue);

        repository.emit(arrivalOf(sessionStatusChanged(status: 'idle', seq: 2)));
        repository.emit(arrivalOf(sessionStatusChanged(status: 'running', seq: 3)));
        await settle();

        expect(read(container).isInterrupting, isFalse);
        controllerOf(container).interrupt();
        expect(repository.commands, hasLength(2));
      },
    );

    test(
      'S-44 · compacting twice sends one session.compact, and the compaction ends the wait',
      () async {
        final ProviderContainer container = build();
        hold(container, 'session-1');

        expect(controllerOf(container).compact(), isTrue);
        expect(controllerOf(container).compact(), isTrue);

        // A command of its own, never a prompt with the engine's words in it (plan 28, B-23).
        expect(repository.commands.single.$1, 'session.compact');
        expect(repository.commands.single.$2, <String, Object?>{'sessionId': 'session-1'});
        expect(read(container).isCompacting, isTrue);

        repository.emit(arrivalOf(sessionCompacted(seq: 4)));
        await settle();

        expect(read(container).isCompacting, isFalse);
        expect(read(container).conversation.entries.single, isA<CompactionLine>());
      },
    );

    test('S-70 · an engine that cannot compact refuses it: said, and askable again', () async {
      const Failure unavailable = ServerFailure(
        code: 'ENGINE_CAPABILITY_UNAVAILABLE',
        messageKey: 'engine.error.capabilityUnavailable',
        params: <String, String>{'engine': anEngine},
        traceId: 'trace-409',
      );
      final ProviderContainer container = build();
      hold(container, 'session-1');

      controllerOf(container).compact();
      repository.emit(const CommandRefused(commandId: 'command-1', failure: unavailable));
      await settle();

      expect(read(container).promptFailure, unavailable);
      expect(read(container).isCompacting, isFalse);
      expect(controllerOf(container).compact(), isTrue);
      expect(repository.commands, hasLength(2));
    });

    test(
      'a compaction the server refused is said like any prompt, and can be asked again',
      () async {
        final ProviderContainer container = build();
        hold(container, 'session-1');

        controllerOf(container).compact();
        repository.emit(const CommandRefused(commandId: 'command-1', failure: refused));
        await settle();

        expect(read(container).promptFailure, refused);
        expect(read(container).isCompacting, isFalse);
      },
    );

    test('a compaction that could not leave says so', () {
      final ProviderContainer container = build();
      hold(container, 'session-1');
      repository.accepts = false;

      expect(controllerOf(container).compact(), isFalse);
      expect(read(container).isCompacting, isFalse);
    });

    test(
      'S-34 · the first prompt a draft sent for this session is this screen’s to refuse',
      () async {
        final ProviderContainer container = build();
        container.read(firstPromptsProvider.notifier).send('session-1', '/heapdumb');
        hold(container, 'session-1');

        repository.emit(const CommandRefused(commandId: 'command-1', failure: refused));
        await settle();

        expect(read(container).promptFailure, refused);
      },
    );
  });

  test('S-126 · a session a draft opened starts on the engine its session.started named', () {
    final ProviderContainer container = build();
    container
        .read(firstPromptsProvider.notifier)
        .send('session-1', 'go', opened: const SessionFacts(engine: 'engine-b'));
    hold(container, 'session-1');

    expect(read(container).conversation.facts.engine, 'engine-b');
  });

  test('S-126 · a session opened elsewhere starts with no engine, until it says', () {
    final ProviderContainer container = build();
    hold(container, 'session-1');

    expect(read(container).conversation.facts.engine, isNull);
  });
}
