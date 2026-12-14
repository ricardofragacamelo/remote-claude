/// The flow of a run, live (plan 36, B-27; D-14): read from `GET /workflow-runs/:id/graph`, and read
/// again — never recomputed here — when the watch of the runs says this run moved. Every event of a
/// window asks one read (S-134), and an answer older than the last one asked is dropped. Without the
/// socket, the last drawing stays and says so; back, it is read again (S-135). Left — the screen
/// closed, or another run opened —, its watch and its pending read go with it (S-136).
library;

import 'dart:async';

import 'package:equatable/equatable.dart';
import 'package:flutter/widgets.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/core/logging/app_logger.dart';
import 'package:remote_claude/core/logging/log_operations.dart';
import 'package:remote_claude/core/logging/logger_provider.dart';
import 'package:remote_claude/core/network/ws_client.dart';
import 'package:remote_claude/core/network/ws_client_provider.dart';
import 'package:remote_claude/features/workflow/workflow.dart';
import 'package:remote_claude/features/workflow_flow/domain/entities/flow_graph.dart';
import 'package:remote_claude/features/workflow_flow/domain/entities/run_flow.dart';
import 'package:remote_claude/features/workflow_flow/domain/repositories/run_graph_repository.dart';
import 'package:remote_claude/features/workflow_flow/flow_providers.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

part 'run_graph_controller.g.dart';

/// What the flow of a run shows: the run on its flow, whether it is live, and the last read that
/// failed while a drawing was already there.
class RunFlowView extends Equatable {
  const RunFlowView({required this.flow, this.online = true, this.failure});

  final RunFlow flow;

  /// The socket is ready and the last read went: what is drawn follows the run.
  final bool online;

  /// The last read again that failed, kept under the drawing it did not replace.
  final Failure? failure;

  @override
  List<Object?> get props => <Object?>[flow, online, failure];
}

/// The run an event of the watch is about, and the name it is logged by — `null` for one that is no
/// run's (a definition changed, an event this build cannot read).
({String runId, String name})? runEventOf(WorkflowEvent event) => switch (event) {
  RunChanged(:final run) => (runId: run.id, name: 'runUpdated'),
  StepChanged(:final String runId) => (runId: runId, name: 'stepUpdated'),
  ErrorRaised(:final String runId) => (runId: runId, name: 'errorRaised'),
  RemediationApplied(:final String runId) => (runId: runId, name: 'remediationApplied'),
  ItemChanged(:final String runId) => (runId: runId, name: 'itemUpdated'),
  _ => null,
};

/// How long the events of a run are gathered into one read (S-134).
@Riverpod(keepAlive: true)
Duration flowReadDelay(Ref ref) => const Duration(milliseconds: 400);

/// The flow of run [runId].
@Riverpod(retry: neverRetry)
class RunGraphController extends _$RunGraphController {
  /// The number of the last read asked; an answer of an older one is dropped.
  int _asked = 0;

  /// The window gathering the events into one read.
  Timer? _window;

  /// The batch drawn, when one was chosen.
  int? _item;

  /// Whether the socket is ready, as last heard.
  bool _ready = true;

  late AppLogger _logger;

  RunGraphRepository get _repository => ref.read(runGraphRepositoryProvider);

  @override
  Future<RunFlowView> build(String runId) {
    ref.watch(runGraphRepositoryProvider);
    final AppLogger logger = _logger = ref.read(appLoggerProvider);
    holdWatch(ref, _onSignal);
    ref.listen<AsyncValue<ConnectionStatus>>(
      connectionStatusProvider,
      (AsyncValue<ConnectionStatus>? _, AsyncValue<ConnectionStatus> next) => _onConnection(next),
      fireImmediately: true,
    );
    ref.onDispose(() {
      _window?.cancel();
      logger.debug('flow left', op: LogOp.workflowFlow, fields: <String, Object?>{'runId': runId});
    });
    return _first();
  }

  /// Reads it again now — the retry, a remediation applied, a batch chosen.
  Future<void> refresh() {
    _window?.cancel();
    return _reread('asked');
  }

  /// Draws the states of batch [item] (S-141).
  Future<void> showItem(int? item) {
    _item = item;
    return refresh();
  }

  /// Back from the background, it is read again: what changed meanwhile was not heard.
  void lifecycleChanged(AppLifecycleState lifecycle) {
    if (lifecycle == AppLifecycleState.resumed) {
      _gather('resumed');
    }
  }

  /// The first read — asked again while a read asked after it was on its way, so the screen never
  /// opens on an answer older than an event it heard.
  Future<RunFlowView> _first() async {
    int ticket;
    RunFlow flow;
    do {
      ticket = ++_asked;
      flow = await _fetch(ticket, 'first');
    } while (ticket != _asked && ref.mounted);
    return RunFlowView(flow: flow, online: _ready);
  }

  void _onSignal(WorkflowSignal signal) {
    switch (signal) {
      case WorkflowStale():
        _gather('stale');
      case WorkflowApplied(:final WorkflowEvent event):
        final ({String runId, String name})? about = runEventOf(event);
        if (about != null && about.runId == runId) {
          _gather(about.name, seq: event.seq);
        }
    }
  }

  void _onConnection(AsyncValue<ConnectionStatus> status) {
    final ConnectionStatus? now = status.value;
    if (now == null || (now == ConnectionStatus.ready) == _ready) {
      return;
    }
    _ready = now == ConnectionStatus.ready;
    _log('flow connection', <String, Object?>{'runId': runId, 'ready': _ready});
    final RunFlowView? last = state.value;
    if (last != null) {
      state = AsyncData<RunFlowView>(
        RunFlowView(flow: last.flow, online: _ready, failure: last.failure),
      );
    }
    if (_ready) {
      _gather('reconnected');
    }
  }

  /// One read for every event of the window: the first opens it, the others ride it (S-134).
  void _gather(String why, {int? seq}) {
    _log('flow event', <String, Object?>{'runId': runId, 'why': why, 'seq': ?seq});
    if (_window?.isActive ?? false) {
      return;
    }
    _window = Timer(ref.read(flowReadDelayProvider), () => unawaited(_reread(why)));
  }

  Future<void> _reread(String why) async {
    if (!ref.mounted) {
      return;
    }
    final int ticket = ++_asked;
    try {
      final RunFlow flow = await _fetch(ticket, why);
      _land(
        ticket,
        (RunFlowView? _) => AsyncData<RunFlowView>(RunFlowView(flow: flow, online: _ready)),
      );
    } on Object catch (error) {
      final Failure failure = asFailure(error);
      _land(ticket, (RunFlowView? last) => _failed(last, failure));
    }
  }

  /// A read that failed keeps the drawing there was (S-135); with none, the screen says why.
  AsyncValue<RunFlowView> _failed(RunFlowView? last, Failure failure) => last == null
      ? AsyncError<RunFlowView>(failure, StackTrace.current)
      : AsyncData<RunFlowView>(
          RunFlowView(
            flow: last.flow,
            online: _ready && failure is! NetworkFailure,
            failure: failure,
          ),
        );

  /// Lands the answer of read [ticket] — only when no read was asked after it.
  void _land(int ticket, AsyncValue<RunFlowView> Function(RunFlowView? last) next) {
    if (!ref.mounted) {
      return;
    }
    if (ticket != _asked) {
      _log('flow answer dropped', <String, Object?>{
        'runId': runId,
        'ticket': ticket,
        'latest': _asked,
      });
      return;
    }
    state = next(state.value);
  }

  Future<RunFlow> _fetch(int ticket, String why) async {
    _log('flow read', <String, Object?>{
      'runId': runId,
      'ticket': ticket,
      'why': why,
      'item': ?_item,
    });
    try {
      final RunFlow flow = await _repository.runGraph(runId, item: _item);
      _log('flow read answered', <String, Object?>{
        'runId': runId,
        'ticket': ticket,
        'nodes': flow.graph.nodes.length,
        'errors': flow.errors.length,
      });
      return flow;
    } on Object catch (error) {
      _log('flow read failed', <String, Object?>{
        'runId': runId,
        'ticket': ticket,
        'err': asFailure(error).code,
      });
      rethrow;
    }
  }

  void _log(String message, Map<String, Object?> fields) =>
      _logger.debug(message, op: LogOp.workflowFlow, fields: fields);
}

/// The graph of the active (or latest) version of workflow [workflowId], without a run (S-146) —
/// `null` when that version has none.
@Riverpod(retry: neverRetry)
Future<FlowGraph?> workflowFlowGraph(Ref ref, String workflowId) async {
  final AppLogger logger = ref.read(appLoggerProvider);
  logger.debug(
    'flow read',
    op: LogOp.workflowFlow,
    fields: <String, Object?>{'workflowId': workflowId},
  );
  try {
    final FlowGraph? graph = await ref.watch(runGraphRepositoryProvider).workflowGraph(workflowId);
    logger.debug(
      'flow read answered',
      op: LogOp.workflowFlow,
      fields: <String, Object?>{'workflowId': workflowId, 'nodes': graph?.nodes.length ?? 0},
    );
    return graph;
  } on Object catch (error) {
    logger.debug(
      'flow read failed',
      op: LogOp.workflowFlow,
      fields: <String, Object?>{'workflowId': workflowId, 'err': asFailure(error).code},
    );
    rethrow;
  }
}
