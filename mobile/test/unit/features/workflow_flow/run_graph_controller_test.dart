/// The flow of a run, live (plan 36, B-27): read from its route (S-133), read again once per window
/// of events with a stale answer dropped (S-134), kept without the socket and read again when it
/// comes back (S-135), and let go — watch and pending read — when the run changes (S-136).
library;

import 'dart:async';

import 'package:fake_async/fake_async.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/core/logging/app_logger.dart';
import 'package:remote_claude/core/logging/log_context.dart';
import 'package:remote_claude/core/logging/logger_provider.dart';
import 'package:remote_claude/core/network/ws_client.dart';
import 'package:remote_claude/core/network/ws_client_provider.dart';
import 'package:remote_claude/features/workflow/domain/entities/run_batch.dart';
import 'package:remote_claude/features/workflow/domain/repositories/workflow_feed.dart';
import 'package:remote_claude/features/workflow/workflow.dart';
import 'package:remote_claude/features/workflow/workflow_providers.dart';
import 'package:remote_claude/features/workflow_flow/domain/entities/flow_graph.dart';
import 'package:remote_claude/features/workflow_flow/domain/entities/run_flow.dart';
import 'package:remote_claude/features/workflow_flow/flow_providers.dart';
import 'package:remote_claude/features/workflow_flow/presentation/providers/run_graph_controller.dart';

import '../../../support/builders/flow.dart';
import '../../../support/fakes/fake_run_graph_repository.dart';
import '../../../support/fakes/fake_workflow_feed.dart';
import '../../../support/fakes/fake_workflow_repository.dart';
import '../../../support/fakes/recording_writer.dart';

const Duration _window = Duration(milliseconds: 100);

const NetworkFailure _offline = NetworkFailure(traceId: 't');

StepChanged _step(int seq, {String runId = 'run-1'}) => StepChanged(
  watchId: 'w1',
  seq: seq,
  runId: runId,
  step: const RunStep(seq: 9, step: 'fix', status: StepStatus.running),
);

/// The socket, as `connectionStatusProvider` reads it: where it is first, then each move.
class _Socket {
  ConnectionStatus now = ConnectionStatus.ready;
  final StreamController<ConnectionStatus> _moves = StreamController<ConnectionStatus>.broadcast();

  Stream<ConnectionStatus> get statuses =>
      Stream<ConnectionStatus>.multi((MultiStreamController<ConnectionStatus> controller) {
        controller.add(now);
        final StreamSubscription<ConnectionStatus> moves = _moves.stream.listen(controller.add);
        controller.onCancel = moves.cancel;
      });

  void move(ConnectionStatus next) {
    now = next;
    _moves.add(next);
  }
}

void main() {
  late FakeRunGraphRepository repo;
  late FakeWorkflowFeed feed;
  late _Socket socket;
  late RecordingWriter recorder;

  setUp(() {
    repo = FakeRunGraphRepository();
    feed = FakeWorkflowFeed();
    socket = _Socket();
    recorder = RecordingWriter();
  });

  ProviderContainer containerOf() => ProviderContainer(
    overrides: <Override>[
      runGraphRepositoryProvider.overrideWithValue(repo),
      workflowRepositoryProvider.overrideWithValue(FakeWorkflowRepository()),
      workflowWsDataSourceProvider.overrideWithValue(feed),
      connectionStatusProvider.overrideWith((Ref ref) => socket.statuses),
      flowReadDelayProvider.overrideWithValue(_window),
      appLoggerProvider.overrideWithValue(
        AppLogger(
          context: const LogContext(appVersion: '1.0.0', platform: 'android'),
          writer: recorder.writer,
        ),
      ),
    ],
  );

  /// Runs [body] in fake time, with a container whose flow of `run-1` is held and its watch acked.
  void live(void Function(FakeAsync async, ProviderContainer container) body) =>
      fakeAsync((FakeAsync async) {
        final ProviderContainer container = containerOf();
        container.listen(runGraphControllerProvider('run-1'), (_, _) {});
        async.flushMicrotasks();
        feed.watching('w1');
        async.flushMicrotasks();
        body(async, container);
        container.dispose();
        async.flushMicrotasks();
      });

  RunFlowView? view(ProviderContainer container, [String runId = 'run-1']) =>
      container.read(runGraphControllerProvider(runId)).value;

  Iterable<String> logged(String message) => recorder.lines.where(
    (String line) => line.contains('"op":"workflow.flow"') && line.contains('"msg":"$message"'),
  );

  group('S-133 · the read', () {
    test('reads the run\'s graph and exposes its nodes, edges, positions and states', () {
      live((FakeAsync async, ProviderContainer container) {
        final RunFlowView shown = view(container)!;
        expect(repo.reads, <String>['run-1']);
        expect(shown.online, isTrue);
        expect(shown.failure, isNull);
        expect(shown.flow.graph.nodes, hasLength(9));
        expect(shown.flow.graph.edges, hasLength(9));
        expect(
          shown.flow.graph.node('fix')!.box,
          const FlowBox(x: 260, y: 140, width: 160, height: 56),
        );
        expect(shown.flow.stateOf('approve')!.state, NodeState.waiting);
        expect(feed.watches, 1);
      });
    });

    test('logs each read in debug, by ids and counts — never a step\'s name', () {
      live((FakeAsync async, ProviderContainer container) {
        expect(logged('flow read'), hasLength(1));
        expect(logged('flow read answered').single, contains('"nodes":9'));
        for (final String line in recorder.lines.where((String l) => l.contains('workflow.flow'))) {
          expect(line, isNot(contains('approve')));
          expect(line, isNot(contains('review')));
        }
      });
    });
  });

  group('S-134 · live', () {
    test('every event of the run in one window asks one read', () {
      live((FakeAsync async, ProviderContainer container) {
        feed
          ..receive(_step(1))
          ..receive(
            const ErrorRaised(
              watchId: 'w1',
              seq: 2,
              runId: 'run-1',
              stepSeq: 9,
              error: RunError(kind: 'timeout'),
            ),
          )
          ..receive(RunChanged(watchId: 'w1', seq: 3, run: aRunSummary()))
          ..receive(
            const RemediationApplied(
              watchId: 'w1',
              seq: 4,
              runId: 'run-1',
              remediation: RunRemediation(at: 'now', action: 'retry'),
            ),
          )
          ..receive(
            const ItemChanged(
              watchId: 'w1',
              seq: 5,
              runId: 'run-1',
              item: RunItem(loop: 'batches', loopSeq: 4, index: 1, status: ItemStatus.running),
            ),
          );
        async.elapse(_window ~/ 2);
        expect(repo.reads, hasLength(1));
        async.elapse(_window);
        expect(repo.reads, hasLength(2));
        expect(logged('flow event'), hasLength(5));

        feed.receive(_step(6));
        async.elapse(_window * 2);
        expect(repo.reads, hasLength(3));
      });
    });

    test('another run\'s events, and a definition changed, ask nothing', () {
      live((FakeAsync async, ProviderContainer container) {
        feed
          ..receive(_step(1, runId: 'run-2'))
          ..receive(const DefinitionChanged(watchId: 'w1', seq: 2, workflowId: 'wf-1'));
        async.elapse(_window * 3);
        expect(repo.reads, <String>['run-1']);
      });
    });

    test('a lost frame reads again, in its window', () {
      live((FakeAsync async, ProviderContainer container) {
        feed.receive(_step(5));
        async.elapse(_window * 2);
        expect(repo.reads, hasLength(2));
        expect(logged('flow event').single, contains('"why":"stale"'));
      });
    });

    test('an answer older than the last read asked is dropped, in either order', () {
      live((FakeAsync async, ProviderContainer container) {
        repo.hold = true;
        feed.receive(_step(1));
        async.elapse(_window * 2);
        feed.receive(_step(2));
        async.elapse(_window * 2);
        expect(repo.held, hasLength(2));

        // The older one lands first: dropped — a newer one is on its way.
        repo.held.first.complete(aRunFlow(review: NodeState.failed));
        async.flushMicrotasks();
        expect(view(container)!.flow.stateOf('review')!.state, NodeState.done);
        expect(logged('flow answer dropped'), hasLength(1));

        repo.held.last.complete(aRunFlow(review: NodeState.running));
        async.flushMicrotasks();
        expect(view(container)!.flow.stateOf('review')!.state, NodeState.running);

        // The older one lands last: dropped too.
        feed.receive(_step(3));
        async.elapse(_window * 2);
        feed.receive(_step(4));
        async.elapse(_window * 2);
        repo.held[3].complete(aRunFlow(review: NodeState.skipped));
        repo.held[2].complete(aRunFlow(review: NodeState.failed));
        async.flushMicrotasks();
        expect(view(container)!.flow.stateOf('review')!.state, NodeState.skipped);
      });
    });

    test('the first read is asked again when a read was asked while it was on its way', () {
      fakeAsync((FakeAsync async) {
        repo.hold = true;
        final ProviderContainer container = containerOf();
        container.listen(runGraphControllerProvider('run-1'), (_, _) {});
        async.flushMicrotasks();
        feed.watching('w1');
        feed.receive(_step(1));
        async.elapse(_window * 2);
        expect(repo.held, hasLength(2));

        repo.held.last.complete(aRunFlow(review: NodeState.running));
        async.flushMicrotasks();
        repo.held.first.complete(aRunFlow(review: NodeState.failed));
        async.flushMicrotasks();
        expect(repo.held, hasLength(3));
        repo.held.last.complete(aRunFlow(review: NodeState.skipped));
        async.flushMicrotasks();
        expect(view(container)!.flow.stateOf('review')!.state, NodeState.skipped);
        container.dispose();
      });
    });

    test('a batch chosen is read at once, by its index — S-141', () {
      live((FakeAsync async, ProviderContainer container) {
        repo.byItem[0] = aRunFlow(item: 0);
        unawaited(container.read(runGraphControllerProvider('run-1').notifier).showItem(0));
        async.flushMicrotasks();
        expect(repo.reads.last, 'run-1 item 0');
        expect(view(container)!.flow.item, 0);

        // The batch stays chosen for the reads the events ask.
        feed.receive(_step(1));
        async.elapse(_window * 2);
        expect(repo.reads.last, 'run-1 item 0');
      });
    });

    test('back from the background, it is read again; going there, not', () {
      live((FakeAsync async, ProviderContainer container) {
        final RunGraphController controller = container.read(
          runGraphControllerProvider('run-1').notifier,
        );
        controller.lifecycleChanged(AppLifecycleState.paused);
        async.elapse(_window * 2);
        expect(repo.reads, hasLength(1));
        controller.lifecycleChanged(AppLifecycleState.resumed);
        async.elapse(_window * 2);
        expect(repo.reads, hasLength(2));
      });
    });
  });

  group('S-135 · offline', () {
    test('without the socket the last graph stays and says so; back, it is read again', () {
      live((FakeAsync async, ProviderContainer container) {
        socket.move(ConnectionStatus.reconnecting);
        async.flushMicrotasks();
        expect(view(container)!.online, isFalse);
        expect(view(container)!.flow.graph.nodes, hasLength(9));

        repo.failure = _offline;
        unawaited(container.read(runGraphControllerProvider('run-1').notifier).refresh());
        async.flushMicrotasks();
        expect(view(container)!.online, isFalse);
        expect(view(container)!.failure, _offline);
        expect(view(container)!.flow.graph.nodes, hasLength(9));
        expect(logged('flow read failed').single, contains('NETWORK_UNREACHABLE'));

        repo
          ..failure = null
          ..flow = aRunFlow(review: NodeState.running);
        socket.move(ConnectionStatus.ready);
        async.elapse(_window * 2);
        expect(view(container)!.online, isTrue);
        expect(view(container)!.failure, isNull);
        expect(view(container)!.flow.stateOf('review')!.state, NodeState.running);
        expect(logged('flow connection'), hasLength(2));
      });
    });

    test('a read the server refused keeps the drawing, said under it, while online', () {
      live((FakeAsync async, ProviderContainer container) {
        const ServerFailure refused = ServerFailure(
          code: 'WORKFLOW_RUN_NOT_FOUND',
          messageKey: 'workflow.error.runNotFound',
          traceId: 't',
        );
        repo.failure = refused;
        unawaited(container.read(runGraphControllerProvider('run-1').notifier).refresh());
        async.flushMicrotasks();
        expect(view(container)!.online, isTrue);
        expect(view(container)!.failure, refused);
      });
    });

    test('with nothing drawn yet, the failure is the screen\'s; back, the read is tried again', () {
      fakeAsync((FakeAsync async) {
        repo.failure = _offline;
        socket.now = ConnectionStatus.closed;
        final ProviderContainer container = containerOf();
        container.listen(runGraphControllerProvider('run-1'), (_, _) {});
        async.flushMicrotasks();
        expect(container.read(runGraphControllerProvider('run-1')).error, _offline);

        unawaited(container.read(runGraphControllerProvider('run-1').notifier).refresh());
        async.flushMicrotasks();
        expect(container.read(runGraphControllerProvider('run-1')).hasValue, isFalse);

        repo.failure = null;
        socket.move(ConnectionStatus.ready);
        async.elapse(_window * 2);
        expect(view(container)!.online, isTrue);
        container.dispose();
      });
    });
  });

  group('S-136 · switching runs', () {
    test('leaving a run lets its watch and its pending read go; the next run is its own', () {
      fakeAsync((FakeAsync async) {
        final ProviderContainer container = containerOf();
        final ProviderSubscription<AsyncValue<RunFlowView>> first = container.listen(
          runGraphControllerProvider('run-1'),
          (_, _) {},
        );
        async.flushMicrotasks();
        feed.watching('w1');
        async.flushMicrotasks();

        // An event opens a window, and the run is left before it closes.
        feed.receive(_step(1));
        first.close();
        async.elapse(_window * 3);
        expect(repo.reads, <String>['run-1']);
        expect(feed.unwatched, <String>['w1']);
        expect(logged('flow left'), hasLength(1));

        repo.flow = aRunFlow(runId: 'run-2');
        container.listen(runGraphControllerProvider('run-2'), (_, _) {});
        async.flushMicrotasks();
        feed.watching('w2', commandId: 'cmd-1');
        async.flushMicrotasks();
        feed.receive(
          const StepChanged(
            watchId: 'w2',
            seq: 1,
            runId: 'run-1',
            step: RunStep(seq: 1, step: 'x', status: StepStatus.running),
          ),
        );
        async.elapse(_window * 3);
        expect(repo.reads, <String>['run-1', 'run-2']);
        container.dispose();
      });
    });

    test('an answer that lands after the run was left is dropped', () {
      fakeAsync((FakeAsync async) {
        final ProviderContainer container = containerOf();
        final ProviderSubscription<AsyncValue<RunFlowView>> held = container.listen(
          runGraphControllerProvider('run-1'),
          (_, _) {},
        );
        async.flushMicrotasks();
        repo.hold = true;
        unawaited(container.read(runGraphControllerProvider('run-1').notifier).refresh());
        async.flushMicrotasks();
        held.close();
        async.flushMicrotasks();
        repo.held.single.complete(aRunFlow());
        async.flushMicrotasks();
        expect(logged('flow read answered'), hasLength(2));
        container.dispose();
      });
    });
  });

  group('the graph of a workflow — S-146', () {
    test('is read by the workflow\'s id and logged by counts', () async {
      final ProviderContainer container = containerOf();
      addTearDown(container.dispose);
      final FlowGraph? graph = await container.read(workflowFlowGraphProvider('wf-1').future);
      expect(graph!.nodes, hasLength(9));
      expect(repo.reads, <String>['workflow wf-1']);
      expect(logged('flow read answered').single, contains('"nodes":9'));
    });

    test('a version with no graph answers none; a refusal is logged by its code', () async {
      repo.workflow = null;
      final ProviderContainer container = containerOf();
      addTearDown(container.dispose);
      expect(await container.read(workflowFlowGraphProvider('wf-1').future), isNull);
      expect(logged('flow read answered').single, contains('"nodes":0'));

      repo.failure = _offline;
      final ProviderContainer other = containerOf();
      addTearDown(other.dispose);
      await expectLater(other.read(workflowFlowGraphProvider('wf-2').future), throwsA(_offline));
      expect(logged('flow read failed').single, contains('NETWORK_UNREACHABLE'));
    });
  });

  test('the run an event is about', () {
    expect(runEventOf(_step(1))?.name, 'stepUpdated');
    expect(runEventOf(const DefinitionChanged(watchId: 'w', seq: 1)), isNull);
    expect(runEventOf(const UnreadWorkflowEvent(watchId: 'w', seq: 1)), isNull);
  });

  test('the window gathering events is a fraction of a second', () {
    final ProviderContainer container = ProviderContainer();
    addTearDown(container.dispose);
    expect(container.read(flowReadDelayProvider), const Duration(milliseconds: 400));
  });
}
