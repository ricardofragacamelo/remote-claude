/// The world a flow screen test mounts (plan 36, F5): the app's own routes of the workflows, the
/// run's record, the flow, the watch and the socket — every one a fake the test drives.
library;

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:remote_claude/app/router.dart';
import 'package:remote_claude/core/logging/app_logger.dart';
import 'package:remote_claude/core/logging/log_context.dart';
import 'package:remote_claude/core/logging/logger_provider.dart';
import 'package:remote_claude/core/network/ws_client.dart';
import 'package:remote_claude/core/network/ws_client_provider.dart';
import 'package:remote_claude/features/workflow/workflow_providers.dart';
import 'package:remote_claude/features/workflow_flow/flow_providers.dart';
import 'package:remote_claude/features/workflow_flow/presentation/providers/run_graph_controller.dart';

import 'fakes/fake_run_graph_repository.dart';
import 'fakes/fake_workflow_feed.dart';
import 'fakes/fake_workflow_repository.dart';
import 'fakes/recording_writer.dart';
import 'pump_app.dart';

/// How long the events of a run are gathered, in these tests.
const Duration flowWindow = Duration(milliseconds: 10);

/// The fakes of one test.
class FlowWorld {
  final FakeWorkflowRepository runs = FakeWorkflowRepository();
  final FakeRunGraphRepository flows = FakeRunGraphRepository();
  final FakeWorkflowFeed feed = FakeWorkflowFeed();
  final StreamController<ConnectionStatus> _socket = StreamController<ConnectionStatus>.broadcast();

  /// The socket moves to [status].
  void move(ConnectionStatus status) => _socket.add(status);

  List<Override> get overrides => <Override>[
    workflowRepositoryProvider.overrideWithValue(runs),
    workflowWsDataSourceProvider.overrideWithValue(feed),
    runGraphRepositoryProvider.overrideWithValue(flows),
    connectionStatusProvider.overrideWith(
      (Ref ref) => Stream<ConnectionStatus>.multi((MultiStreamController<ConnectionStatus> out) {
        out.add(ConnectionStatus.ready);
        final StreamSubscription<ConnectionStatus> moves = _socket.stream.listen(out.add);
        out.onCancel = moves.cancel;
      }),
    ),
    flowReadDelayProvider.overrideWithValue(flowWindow),
    appLoggerProvider.overrideWithValue(
      AppLogger(
        context: const LogContext(appVersion: '1.0.0', platform: 'android'),
        writer: RecordingWriter().writer,
      ),
    ),
  ];

  /// Mounts the app's routes of the workflows at [location].
  Future<void> pump(
    WidgetTester tester,
    String location, {
    Locale locale = const Locale('en'),
  }) async {
    await tester.pumpRouted(
      <RouteBase>[workflowPageRoute()],
      initialLocation: location,
      overrides: overrides,
      locale: locale,
    );
    await tester.pumpAndSettle();
  }
}

/// The node [id] of the canvas.
Finder flowNode(String id) => find.byKey(ValueKey<String>('flow-node-$id'));
