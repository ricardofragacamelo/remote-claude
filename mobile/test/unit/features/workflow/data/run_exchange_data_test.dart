/// The exchange of runs at the edges of the phone (plan 33, F4): an imported run as the route reads
/// it, the export of a run written into a file, the event of an imported run, and the folder of the
/// share sheet.
library;

import 'dart:convert';
import 'dart:io';
import 'dart:math';

import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/core/logging/app_logger.dart';
import 'package:remote_claude/core/logging/log_context.dart';
import 'package:remote_claude/core/network/trace.dart';
import 'package:remote_claude/core/network/ws_client.dart';
import 'package:remote_claude/features/diagnostics/data/engines/share_folder.dart';
import 'package:remote_claude/features/files/domain/entities/download.dart';
import 'package:remote_claude/features/workflow/data/datasources/workflow_api_data_source.dart';
import 'package:remote_claude/features/workflow/data/datasources/workflow_ws_data_source.dart';
import 'package:remote_claude/features/workflow/data/engines/share_folder_run_files.dart';
import 'package:remote_claude/features/workflow/data/repositories/run_exports_impl.dart';
import 'package:remote_claude/features/workflow/data/repositories/workflow_repository_impl.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_run.dart';
import 'package:remote_claude/features/workflow/domain/ports/run_files.dart';
import 'package:remote_claude/features/workflow/domain/repositories/workflow_feed.dart';

import '../../../../support/builders/frames.dart';
import '../../../../support/builders/workflow_wire.dart';
import '../../../../support/fakes/fake_credentials.dart';
import '../../../../support/fakes/fake_frame_socket.dart';
import '../../../../support/fakes/http_client.dart';
import '../../../../support/fakes/recording_writer.dart';

void main() {
  late Directory root;

  setUp(() => root = Directory.systemTemp.createTempSync('run-exchange-'));
  tearDown(() => root.deleteSync(recursive: true));

  group('the routes — plan 33, B-25, B-26', () {
    late ScriptedHttp http;

    setUp(() => http = ScriptedHttp());
    tearDown(() => http.dispose());

    test('reads an imported run: where it came from, when it leaves, its conversations', () async {
      final Map<String, Object?> wire = aWireRun(
        steps: <Map<String, Object?>>[
          <String, Object?>{
            ...aWireStep(),
            'session': <String, Object?>{
              'id': 's-1',
              'conversation': null,
              'title': 'Review',
              'available': false,
            },
          },
        ],
      );
      http.adapter.body = jsonEncode(<String, Object?>{
        ...wire,
        'origin': 'imported',
        'imported': <String, Object?>{
          'originRunId': 'o-1',
          'importedAt': '2026-12-08T10:00:00.000Z',
          'importedBy': 'u',
          'fileName': 'run.zip',
        },
        'retention': <String, Object?>{'leavesAt': null, 'leavesWithNextRun': true},
      });

      final WorkflowRun run = await WorkflowRepositoryImpl(
        HttpWorkflowApiDataSource(http.client),
      ).run('run-1');

      expect(run.summary.imported, isTrue);
      expect(
        run.importOrigin,
        ImportOrigin(importedAt: DateTime.utc(2026, 12, 8, 10), fileName: 'run.zip'),
      );
      expect(run.retention, const RunRetention(withNextRun: true));
      expect(run.steps.single.session, const RunSession(title: 'Review', available: false));
      expect(controlsOf(run.summary), isEmpty);
    });

    test('writes the export of a run into the file it is given, with its format — S-133', () async {
      http.adapter.body = '# the report';
      final String into = '${root.path}/report.md';
      final List<int?> totals = <int?>[];

      final bool kept = await RunExportsImpl(HttpWorkflowApiDataSource(http.client)).download(
        'run 1',
        RunShareFormat.report,
        into: into,
        onProgress: (int _, int? total) => totals.add(total),
        cancel: DownloadCancel(),
      );

      expect(kept, isTrue);
      expect(http.adapter.requests.last.uri.path, '/workflow-runs/run%201/export');
      expect(http.adapter.requests.last.uri.queryParameters, <String, String>{'format': 'md'});
      expect(File(into).readAsStringSync(), '# the report');
    });

    test('stops when cancelled before it starts — S-134', () async {
      http.adapter.body = 'zip';
      final DownloadCancel cancel = DownloadCancel()..cancel();

      final bool kept = await RunExportsImpl(HttpWorkflowApiDataSource(http.client)).download(
        'run-1',
        RunShareFormat.bundle,
        into: '${root.path}/run.zip',
        onProgress: (int _, int? _) {},
        cancel: cancel,
      );

      expect(kept, isFalse);
    });
  });

  group('the folder of the share sheet — D-19', () {
    test('gives a path in the folder of plan 18, and deletes it — or says it could not', () async {
      final RecordingWriter recorder = RecordingWriter();
      final AppLogger logger = AppLogger(
        context: const LogContext(appVersion: '0.0.1', platform: 'android'),
        writer: recorder.writer,
      );
      final ShareFolderRunFiles folder = ShareFolderRunFiles(
        ShareFolder(base: () async => root),
        logger,
      );

      final String path = await folder.fresh('workflow-run-1.md');
      File(path).writeAsStringSync('x');
      await folder.discard(path);
      await folder.discard(path);
      final Directory locked = Directory('${root.path}/locked')..createSync();
      final File kept = File('${locked.path}/kept.md')..writeAsStringSync('x');
      Process.runSync('chmod', <String>['555', locked.path]);
      await folder.discard(kept.path);
      Process.runSync('chmod', <String>['755', locked.path]);
      expect(kept.existsSync(), isTrue);
      expect(recorder.lines.any((String line) => line.contains('could not be deleted')), isTrue);

      expect(path, endsWith('/share/workflow-run-1.md'));
      expect(File(path).existsSync(), isFalse);
      await logger.dispose();
    });
  });

  group('the socket — plan 33, B-26', () {
    test('puts an imported run in the open list as a run that started — S-140', () async {
      late FakeFrameSocket socket;
      final AppLogger logger = AppLogger(
        context: const LogContext(appVersion: '0.0.1', platform: 'android'),
        writer: RecordingWriter().writer,
      );
      final WsClient client = WsClient(
        url: Uri.parse('ws://localhost/ws'),
        credentials: FakeCredentials(),
        logger: logger,
        appVersion: '0.0.1',
        connect: (Uri _) => socket = FakeFrameSocket(),
        schedule: (void Function() body, Duration delay) => () {},
        random: Random(1),
        traceIds: TraceIds(random: Random(1)),
      );
      final WorkflowWsDataSource source = WorkflowWsDataSource(client, logger: logger);
      final List<WorkflowFeedUpdate> updates = <WorkflowFeedUpdate>[];
      source.updates.listen(updates.add);
      client.connect();
      await Future<void>.delayed(Duration.zero);
      socket.deliver(connectionReady());
      await Future<void>.delayed(Duration.zero);

      socket.deliver(
        frame(
          kind: 'event',
          type: 'workflow.runImported',
          seq: 1,
          payload: <String, Object?>{
            'watchId': 'w1',
            'run': <String, Object?>{...aWireRunSummary(id: 'run-9'), 'origin': 'imported'},
          },
        ),
      );
      await Future<void>.delayed(Duration.zero);

      final RunChanged changed = updates.whereType<RunChanged>().single;
      expect(changed.run.id, 'run-9');
      expect(changed.run.imported, isTrue);
      await source.dispose();
      await client.dispose();
      await logger.dispose();
    });
  });
}
