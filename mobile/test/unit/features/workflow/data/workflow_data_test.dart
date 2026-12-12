/// The routes and the socket of the workflows, as the app reaches them (plan 32, B-40, S-208).
library;

import 'dart:convert';
import 'dart:math';

import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/core/logging/app_logger.dart';
import 'package:remote_claude/core/logging/log_context.dart';
import 'package:remote_claude/core/network/trace.dart';
import 'package:remote_claude/core/network/ws_client.dart';
import 'package:remote_claude/features/workflow/data/datasources/workflow_api_data_source.dart';
import 'package:remote_claude/features/workflow/data/datasources/workflow_ws_data_source.dart';
import 'package:remote_claude/features/workflow/data/repositories/workflow_repository_impl.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_item.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_run.dart';
import 'package:remote_claude/features/workflow/domain/repositories/workflow_feed.dart';

import '../../../../support/builders/frames.dart';
import '../../../../support/builders/workflow_wire.dart';
import '../../../../support/fakes/fake_credentials.dart';
import '../../../../support/fakes/fake_frame_socket.dart';
import '../../../../support/fakes/http_client.dart';
import '../../../../support/fakes/recording_writer.dart';

void main() {
  group('the routes', () {
    late ScriptedHttp http;

    setUp(() => http = ScriptedHttp());
    tearDown(() => http.dispose());

    WorkflowRepositoryImpl repository() =>
        WorkflowRepositoryImpl(HttpWorkflowApiDataSource(http.client));

    String lastPath() => http.adapter.requests.last.uri.path;
    String lastMethod() => http.adapter.requests.last.method;
    Object? lastBody() => http.adapter.requests.last.data;

    test('reads the list, one workflow and the inputs of a version', () async {
      http.adapter.body = jsonEncode(<String, Object?>{
        'items': <Object?>[
          aWireSummary(lastRun: <String, Object?>{'id': 'run-1', 'status': 'failed'}),
          aWireSummary(id: 'wf-2', activeVersion: null, valid: false),
        ],
        'paused': true,
        'held': 3,
      });
      final WorkflowList list = await repository().list();
      expect(lastPath(), '/workflows');
      expect(list.paused, isTrue);
      expect(list.held, 3);
      expect(list.items.first.lastRun, const WorkflowLastRun(id: 'run-1', status: 'failed'));
      expect(list.items.last.state, WorkflowState.invalid);

      http.adapter.body = jsonEncode(
        aWireDetail(active: null, lastActivation: anActivation(1), latest: 2),
      );
      final WorkflowDetail detail = await repository().detail('wf 1');
      expect(lastPath(), '/workflows/wf%201');
      expect(detail.latestVersion, 2);
      expect(detail.reactivatable, const WorkflowActivation(version: 1, contentHash: 'hash-1'));

      http.adapter.body = jsonEncode(
        aWireVersion(
          number: 1,
          inputs: <Map<String, Object?>>[
            aWireInput('a', 'text'),
            aWireInput('b', 'number'),
            aWireInput('c', 'boolean'),
            aWireInput('d', 'enum', options: <String>['x', 'y']),
            aWireInput('e', 'path'),
            aWireInput('f', 'list'),
            aWireInput('g', 'future', mandatory: true, example: 'z', defaultValue: 'q'),
          ],
        ),
      );
      final List<RunInput> inputs = await repository().inputsOf('wf-1', 1);
      expect(lastPath(), '/workflows/wf-1/versions/1');
      expect(inputs.map((RunInput input) => input.type), <RunInputType>[
        RunInputType.text,
        RunInputType.number,
        RunInputType.boolean,
        RunInputType.choice,
        RunInputType.path,
        RunInputType.list,
        RunInputType.unknown,
      ]);
      expect(inputs[3].options, <String>['x', 'y']);
      expect(inputs.last.mandatory, isTrue);

      http.adapter.body = jsonEncode(aWireVersion(outline: false));
      expect(await repository().inputsOf('wf-1', 1), isEmpty);
    });

    test(
      'reads the workflows a conflict named, and who answered an answer step — plan 35, B-24',
      () async {
        http.adapter.body = jsonEncode(<String, Object?>{
          'items': <Object?>[
            <String, Object?>{
              ...aWireSummary(),
              'conflictsWith': <Object?>[
                <String, Object?>{'workflowId': 'wf-2', 'workflowName': 'weekly'},
              ],
            },
            aWireSummary(id: 'wf-2'),
          ],
          'paused': false,
          'held': 0,
        });
        final WorkflowList list = await repository().list();
        expect(list.items.first.conflictsWith, <String>['weekly']);
        expect(list.items.last.conflictsWith, isEmpty);

        http.adapter.body = jsonEncode(
          aWireRun(
            steps: <Map<String, Object?>>[
              aWireStep(output: <String, Object?>{'answeredBy': 'responder', 'confidence': 'high'}),
              aWireStep(
                seq: 2,
                output: <String, Object?>{'answeredBy': 'responder', 'handedOver': 'unsure'},
              ),
              aWireStep(seq: 3, output: <String, Object?>{'answeredBy': 7}),
            ],
          ),
        );
        final WorkflowRun run = await repository().run('run-1');
        expect(
          run.steps.map((RunStep step) => (step.answeredBy, step.handedOver)),
          <(String?, String?)>[('responder', null), ('responder', 'unsure'), (null, null)],
        );
      },
    );

    test('turns on, off, pauses and starts', () async {
      http.adapter.body = jsonEncode(aWireDetail());
      await repository().activate(
        'wf-1',
        const WorkflowActivation(version: 1, contentHash: 'hash-1'),
      );
      expect((lastMethod(), lastPath()), ('POST', '/workflows/wf-1/activation'));
      expect(lastBody(), <String, Object?>{'version': 1, 'contentHash': 'hash-1'});

      http.adapter
        ..status = 204
        ..body = '';
      await repository().deactivate('wf-1');
      expect((lastMethod(), lastPath()), ('DELETE', '/workflows/wf-1/activation'));

      http.adapter
        ..status = 200
        ..body = '{"paused":true,"held":0}';
      final WorkflowList paused = await repository().setPaused(
        const WorkflowList(items: <WorkflowItem>[], paused: false, held: 0),
        paused: true,
      );
      expect((lastMethod(), lastPath()), ('PUT', '/workflows/pause'));
      expect(lastBody(), <String, Object?>{'paused': true});
      expect(paused.paused, isTrue);

      http.adapter
        ..status = 202
        ..body = '{"runId":"run-9","held":false}';
      final RunStart started = await repository().start(
        'wf-1',
        const <RunInput>[
          RunInput(name: 'n', type: RunInputType.number, label: 'N'),
          RunInput(name: 'b', type: RunInputType.boolean, label: 'B'),
          RunInput(name: 'l', type: RunInputType.list, label: 'L'),
          RunInput(name: 't', type: RunInputType.text, label: 'T'),
          RunInput(name: 'x', type: RunInputType.number, label: 'X'),
          RunInput(name: 'empty', type: RunInputType.text, label: 'E'),
        ],
        const <String, String>{
          'n': '4.5',
          'b': 'true',
          'l': 'one\n\n two \n',
          't': ' text ',
          'x': 'nope',
          'empty': '  ',
        },
      );
      expect((lastMethod(), lastPath()), ('POST', '/workflows/wf-1/runs'));
      expect(lastBody(), <String, Object?>{
        'inputs': <String, Object?>{
          'n': 4.5,
          'b': true,
          'l': <String>['one', 'two'],
          't': 'text',
          'x': 'nope',
        },
      });
      expect(started, const RunStart(runId: 'run-9', held: false));
    });

    test('reads the runs and one run, and applies controls and remediations', () async {
      http.adapter.body = jsonEncode(<String, Object?>{
        'items': <Object?>[
          aWireRunSummary(hold: 'pause'),
          aWireRunSummary(id: 'run-2', status: 'brandNew', startedAt: null),
        ],
        'nextCursor': null,
      });
      final List<RunSummary> runs = await repository().runs();
      expect(lastPath(), '/workflow-runs');
      expect(runs.first.holdKind, 'pause');
      expect(runs.first.cost.budget, '1.00');
      expect(runs.last.status, RunStatus.unknown);
      expect(runs.last.startedAt, isNull);

      http.adapter.body = jsonEncode(
        aWireRun(
          steps: <Map<String, Object?>>[
            aWireStep(output: <String, Object?>{'ok': true}),
            aWireStep(
              seq: 2,
              status: 'failed',
              prompt: null,
              error: aWireError(
                kind: 'limitExceeded',
                params: <String, Object?>{'limit': 'cost', 'max': 2, 'none': null},
                details: 'exit 1',
              ),
            ),
            aWireStep(seq: 3, status: 'strange'),
          ],
          decisions: <Map<String, Object?>>[
            <String, Object?>{
              'id': 'd-1',
              'seq': 1,
              'step': 'ask',
              'title': 'Ship?',
              'status': 'answered',
              'answers': null,
              'by': 'user-1',
              'from': 'mobile',
              'at': null,
            },
          ],
          remediations: <Map<String, Object?>>[aWireRemediation()],
        ),
      );
      final WorkflowRun run = await repository().run('run-1');
      expect(lastPath(), '/workflow-runs/run-1');
      expect(run.summary.workflowName, 'nightly');
      expect(run.steps.first.output, '{\n  "ok": true\n}');
      expect(run.steps[1].error?.params, <String, String>{'limit': 'cost', 'max': '2'});
      expect(run.steps[1].error?.details, 'exit 1');
      expect(run.steps.last.status, StepStatus.unknown);
      expect(
        run.decisions.single,
        const RunDecision(id: 'd-1', title: 'Ship?', answered: true, from: 'mobile', seq: 1),
      );
      expect(run.remediations.single.errorSeq, 2);

      final String control = jsonEncode(<String, Object?>{
        'run': aWireRunSummary(status: 'paused'),
        'applied': true,
      });
      http.adapter
        ..status = 202
        ..body = control;
      expect((await repository().control('run-1', RunControl.proceed)).status, RunStatus.paused);
      expect((lastMethod(), lastPath()), ('POST', '/workflow-runs/run-1/continue'));

      await repository().remedy('run-1', errorSeq: 2, action: 'retry');
      expect(lastPath(), '/workflow-runs/run-1/remediations');
      expect(lastBody(), <String, Object?>{'error': 2, 'action': 'retry'});
    });

    test('a body it cannot read is an unexpected failure, a refusal its own', () async {
      http.adapter.body = '{"items":"nope"}';
      final WorkflowRepositoryImpl repo = repository();
      for (final Future<Object?> Function() read in <Future<Object?> Function()>[
        repo.list,
        () => repo.detail('x'),
        () => repo.inputsOf('x', 1),
        () => repo.start('x', const <RunInput>[], const <String, String>{}),
        repo.runs,
        () => repo.run('x'),
        () => repo.control('x', RunControl.pause),
        () => repo.remedy('x', errorSeq: 1, action: 'retry'),
        () => repo.setPaused(
          const WorkflowList(items: <WorkflowItem>[], paused: false, held: 0),
          paused: true,
        ),
      ]) {
        await expectLater(read(), throwsA(isA<UnexpectedFailure>()));
      }
      http.adapter.body = '[]';
      await expectLater(repo.list(), throwsA(isA<UnexpectedFailure>()));

      http.adapter
        ..status = 409
        ..body =
            '{"error":{"code":"WORKFLOW_REMEDIATION_STALE","messageKey":"workflow.error.remediationStale","traceId":"t"}}';
      await expectLater(
        repo.remedy('x', errorSeq: 1, action: 'retry'),
        throwsA(isA<Failure>().having((Failure f) => f.code, 'code', 'WORKFLOW_REMEDIATION_STALE')),
      );
    });
  });

  group('the socket', () {
    late FakeFrameSocket socket;
    late WsClient client;
    late AppLogger logger;
    late RecordingWriter recorder;
    late WorkflowWsDataSource source;
    late List<WorkflowFeedUpdate> updates;

    setUp(() async {
      recorder = RecordingWriter();
      logger = AppLogger(
        context: const LogContext(appVersion: '0.0.1', platform: 'android'),
        writer: recorder.writer,
      );
      client = WsClient(
        url: Uri.parse('ws://localhost/ws'),
        credentials: FakeCredentials(),
        logger: logger,
        appVersion: '0.0.1',
        connect: (Uri _) => socket = FakeFrameSocket(),
        schedule: (void Function() body, Duration delay) => () {},
        random: Random(1),
        traceIds: TraceIds(random: Random(1)),
      );
      source = WorkflowWsDataSource(client, logger: logger);
      updates = <WorkflowFeedUpdate>[];
      source.updates.listen(updates.add);
      client.connect();
      await Future<void>.delayed(Duration.zero);
      socket.deliver(connectionReady());
      await Future<void>.delayed(Duration.zero);
    });

    tearDown(() async {
      await source.dispose();
      await client.dispose();
      await logger.dispose();
    });

    Map<String, Object?> lastSent() => jsonDecode(socket.sent.last) as Map<String, Object?>;

    String event(String type, int seq, Map<String, Object?> payload) => frame(
      kind: 'event',
      type: type,
      seq: seq,
      payload: <String, Object?>{'watchId': 'w1', ...payload},
    );

    test('hands on a batch added or moved — plan 34, S-202', () async {
      final String? id = source.watch();
      socket
        ..deliver(
          frame(
            kind: 'ack',
            type: 'workflow.watching',
            correlationId: id,
            payload: <String, Object?>{'watchId': 'w1'},
          ),
        )
        ..deliver(
          event('workflow.itemUpdated', 1, <String, Object?>{
            'runId': 'run-1',
            'item': <String, Object?>{
              'loop': 'each',
              'loopSeq': 1,
              'index': 0,
              'label': 'a',
              'labelOrigin': 'user',
              'status': 'done',
              'attempts': 0,
              'visits': 1,
              'startedAt': null,
              'finishedAt': null,
              'handoff': null,
              'verification': null,
              'commit': null,
            },
          }),
        );
      await Future<void>.delayed(Duration.zero);

      final ItemChanged changed = updates.whereType<ItemChanged>().single;
      expect(changed.runId, 'run-1');
      expect(changed.item.name, 'a');
    });

    test('watches with no run, reads the ack and the five events, and ignores the rest', () async {
      final String? id = source.watch();
      expect(lastSent()['type'], 'workflow.watch');
      expect(lastSent()['payload'], <String, Object?>{});
      expect(await source.readiness.first, isTrue);

      socket
        ..deliver(
          frame(
            kind: 'ack',
            type: 'workflow.watching',
            correlationId: id,
            payload: <String, Object?>{'watchId': 'w1'},
          ),
        )
        ..deliver(event('workflow.runUpdated', 1, <String, Object?>{'run': aWireRunSummary()}))
        ..deliver(
          event('workflow.stepUpdated', 2, <String, Object?>{
            'runId': 'run-1',
            'step': aWireStep(),
          }),
        )
        ..deliver(
          event('workflow.errorRaised', 3, <String, Object?>{
            'runId': 'run-1',
            'seq': 4,
            'error': aWireError(),
          }),
        )
        ..deliver(
          event('workflow.remediationApplied', 4, <String, Object?>{
            'runId': 'run-1',
            'remediation': aWireRemediation(),
          }),
        )
        ..deliver(
          event('workflow.definitionChanged', 5, <String, Object?>{
            'workflowId': null,
            'change': 'paused',
            'version': null,
          }),
        )
        ..deliver(event('workflow.stepUpdated', 6, <String, Object?>{'runId': 'run-1'}))
        ..deliver(event('audit.appended', 7, <String, Object?>{}))
        ..deliver(
          frame(kind: 'event', type: 'workflow.runUpdated', seq: 8, payload: <String, Object?>{}),
        );
      await Future<void>.delayed(Duration.zero);

      expect(updates.first, isA<WorkflowWatching>());
      expect((updates.first as WorkflowWatching).commandId, id);
      final List<WorkflowEvent> events = updates.whereType<WorkflowEvent>().toList();
      expect(events.map((WorkflowEvent e) => e.runtimeType), <Type>[
        RunChanged,
        StepChanged,
        ErrorRaised,
        RemediationApplied,
        DefinitionChanged,
        UnreadWorkflowEvent,
      ]);
      expect(events.map((WorkflowEvent e) => e.seq), <int>[1, 2, 3, 4, 5, 6]);
      expect((events[2] as ErrorRaised).stepSeq, 4);
      expect((events[4] as DefinitionChanged).workflowId, isNull);
      final Iterable<String> watchLines = recorder.lines.where(
        (String line) => line.contains('"op":"workflow.watch"'),
      );
      expect(watchLines, isNotEmpty);
      expect(watchLines.any((String line) => line.contains('Review the change')), isFalse);

      expect(source.unwatch('w1'), isTrue);
      expect(lastSent()['type'], 'workflow.unwatch');
      expect(lastSent()['payload'], <String, Object?>{'watchId': 'w1'});
    });
  });
}
