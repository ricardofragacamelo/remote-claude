/// What the app reads and sends of the chained work (plan 34, F8): the models and a run of one,
/// the batches of a run, a control of a batch, a remediation with its text or rule, a log and a
/// diff — over the routes, and the batch frame of the socket.
library;

import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/features/workflow/data/datasources/workflow_api_data_source.dart';
import 'package:remote_claude/features/workflow/data/mappers/workflow_run_mapper.dart';
import 'package:remote_claude/features/workflow/data/mappers/workflow_template_mapper.dart';
import 'package:remote_claude/features/workflow/data/repositories/workflow_repository_impl.dart';
import 'package:remote_claude/features/workflow/domain/entities/run_batch.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_item.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_run.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_template.dart';

import '../../../../support/builders/workflow_wire.dart';
import '../../../../support/fakes/http_client.dart';

/// A batch as the contract carries it.
Map<String, Object?> _wireItem(int index, {String status = 'done', Map<String, Object?>? commit}) =>
    <String, Object?>{
      'loop': 'each',
      'loopSeq': 1,
      'index': index,
      'label': index == 1 ? null : 'batch $index',
      'labelOrigin': 'user',
      'status': status,
      'attempts': 2,
      'visits': 1,
      'startedAt': '2026-12-07T10:00:00.000Z',
      'finishedAt': '2026-12-07T10:00:05.000Z',
      'handoff': <String, Object?>{
        'status': 'partial',
        'summary': 'half',
        'filesChanged': <String>['a.ts'],
        'decisionsTaken': <String>[],
        'remaining': <String>['b'],
        'openIssues': <String>[],
        'needsDecision': <Object?>[],
      },
      'verification': <String, Object?>{
        'passed': false,
        'exitCode': 1,
        'summary': '\n 3 failed\nmore',
        'log': 'check-$index-1',
      },
      'commit': commit,
    };

void main() {
  group('the routes of the chained work', () {
    late ScriptedHttp http;

    setUp(() => http = ScriptedHttp());
    tearDown(() => http.dispose());

    WorkflowRepositoryImpl repository() =>
        WorkflowRepositoryImpl(HttpWorkflowApiDataSource(http.client));

    String lastPath() => http.adapter.requests.last.uri.path;
    Object? lastBody() => http.adapter.requests.last.data;

    test('reads the models, and starts one with its key — S-199, S-201', () async {
      http.adapter.body = jsonEncode(<String, Object?>{
        'templates': <Object?>[
          <String, Object?>{
            'id': 'batches',
            'titleKey': 'workflow.template.batchesTitle',
            'descriptionKey': 'workflow.template.batchesDescription',
            'inputs': <Object?>[
              <String, Object?>{
                'name': 'spec',
                'type': 'path',
                'labelKey': 'workflow.template.inputSpec',
                'required': true,
              },
              <String, Object?>{
                'name': 'batches',
                'type': 'list',
                'labelKey': 'workflow.template.inputBatches',
                'required': true,
              },
              <String, Object?>{
                'name': 'verify',
                'type': 'text',
                'labelKey': 'workflow.template.inputVerify',
                'required': false,
                'defaultValue': 'npm test',
              },
            ],
            'available': true,
            'budgetRequired': false,
          },
        ],
      });
      final List<WorkflowTemplate> templates = await repository().templates();
      expect(lastPath(), '/workflow-templates');
      expect(templates.single.inputs.map((TemplateInput input) => input.type), <TemplateInputType>[
        TemplateInputType.path,
        TemplateInputType.list,
        TemplateInputType.text,
      ]);
      expect(templates.single.inputs.last.defaultValue, 'npm test');

      http.adapter.body = jsonEncode(<String, Object?>{'runId': 'run-7', 'held': false});
      final RunStart started = await repository().startTemplate(
        'batches',
        const TemplateRequest(
          workspace: '/srv/app',
          inputs: <String, Object>{
            'batches': <String>['a'],
          },
          autonomy: AutonomyProfile.supervised,
          commit: CommitPolicy.never,
          budgetUsd: 2.5,
          timeout: '1h',
        ),
        'key-1',
      );
      expect(started.runId, 'run-7');
      expect(lastPath(), '/workflow-templates/batches/runs');
      expect(http.adapter.requests.last.headers['Idempotency-Key'], 'key-1');
      expect(lastBody(), <String, Object?>{
        'inputs': <String, Object?>{
          'batches': <String>['a'],
        },
        'workspace': '/srv/app',
        'autonomy': 'supervised',
        'commit': 'never',
        'budgetUsd': 2.5,
        'timeout': '1h',
      });
    });

    test(
      'controls a batch, remedies with a text or a rule, reads a log and a diff — B-35',
      () async {
        http.adapter.body = jsonEncode(<String, Object?>{
          'run': aWireRunSummary(),
          'applied': true,
        });
        await repository().controlItem('run 1', 2, ItemControl.retry, revertCommit: true);
        expect(lastPath(), '/workflow-runs/run%201/items/2/retry');
        expect(lastBody(), <String, Object?>{'revertCommit': true});
        await repository().controlItem('run-1', 0, ItemControl.skip);
        expect(lastBody(), <String, Object?>{});

        await repository().remedyWith(
          'run-1',
          errorSeq: 3,
          action: 'retryWithGuidance',
          text: 'go',
        );
        expect(lastBody(), <String, Object?>{
          'error': 3,
          'action': 'retryWithGuidance',
          'text': 'go',
        });
        await repository().remedyWith(
          'run-1',
          errorSeq: 3,
          action: 'grantRuleAndRetry',
          rulePattern: 'shell(make)',
        );
        expect(lastBody(), <String, Object?>{
          'error': 3,
          'action': 'grantRuleAndRetry',
          'rule': <String, Object?>{'pattern': 'shell(make)', 'scope': 'project'},
        });

        http.adapter.body = jsonEncode(<String, Object?>{
          'name': 'check-1',
          'text': 'FAIL',
          'truncated': true,
          'size': 4,
        });
        expect(
          await repository().log('run-1', 'check 1'),
          const RunEvidenceText(text: 'FAIL', truncated: true),
        );
        expect(lastPath(), '/workflow-runs/run-1/logs/check%201');

        http.adapter.body = jsonEncode(<String, Object?>{
          'text': '+ a',
          'truncated': false,
          'from': 'abc',
          'to': null,
        });
        expect((await repository().diff('run-1', 4)).text, '+ a');
        expect(http.adapter.requests.last.uri.queryParameters, <String, String>{'item': '4'});
        await repository().diff('run-1', null);
        expect(http.adapter.requests.last.uri.queryParameters, isEmpty);
        expect(lastPath(), '/workflow-runs/run-1/diff');
      },
    );

    test('a shape it cannot read is an unexpected failure', () async {
      http.adapter.body = jsonEncode(<String, Object?>{'templates': 'no'});
      await expectLater(repository().templates(), throwsA(isA<UnexpectedFailure>()));
      http.adapter.body = jsonEncode(<String, Object?>{'text': 1});
      await expectLater(repository().log('run-1', 'x'), throwsA(isA<UnexpectedFailure>()));
      await expectLater(repository().diff('run-1', null), throwsA(isA<UnexpectedFailure>()));
    });
  });

  group('the batches of a run, read — S-202', () {
    test('reads each batch, its note, its verification and its commit; a step its batch', () {
      final WorkflowRun? run = workflowRunFrom(<String, Object?>{
        ...aWireRun(
          steps: <Map<String, Object?>>[
            <String, Object?>{
              ...aWireStep(),
              'item': <String, Object?>{'index': 0, 'value': 'batch 0'},
              'cost': '0.25',
              'error': <String, Object?>{
                ...aWireError(),
                'log': 'check-0-1',
                'diagnosis': <String, Object?>{'probableCause': 'a typo', 'guidance': 'fix it'},
              },
            },
          ],
          decisions: <Map<String, Object?>>[
            <String, Object?>{
              'id': 'd-2',
              'seq': 1,
              'step': 'check',
              'title': 'workflow.decision.parkedTitle',
              'titleKey': 'workflow.decision.parkedTitle',
              'titleParams': <String, Object?>{'step': 'fix', 'kind': null},
              'status': 'open',
              'answers': null,
              'by': null,
              'from': null,
              'at': null,
            },
          ],
        ),
        'items': <Object?>[
          _wireItem(0, commit: <String, Object?>{'sha': 'abc1234def', 'branch': 'b'}),
          _wireItem(1, status: 'surprising'),
        ],
      });

      expect(run, isNotNull);
      final RunItem first = run!.items.first;
      expect(first.name, 'batch 0');
      expect(run.items.last.name, '#2');
      expect(run.items.last.status, ItemStatus.unknown);
      expect(first.handoff?.remaining, <String>['b']);
      expect(first.verification?.headline, '3 failed');
      expect(first.commit?.short, 'abc1234');
      expect(first.committed, isTrue);
      expect(first.durationAt(DateTime.utc(2030)), const Duration(seconds: 5));
      expect(run.steps.single.itemIndex, 0);
      expect(run.steps.single.cost, '0.25');
      expect(run.steps.single.error?.log, 'check-0-1');
      expect(run.steps.single.error?.cause, 'a typo');
      expect(run.steps.single.error?.guidance, 'fix it');
      expect(run.decisions.single.titleKey, 'workflow.decision.parkedTitle');
      expect(run.decisions.single.titleParams, <String, String>{'step': 'fix'});
    });

    test('a run without batches reads none', () {
      expect(workflowRunFrom(aWireRun())?.items, isEmpty);
    });
  });

  group('the batches of a run, as the panel reads them', () {
    RunItem batch(int index, {int loopSeq = 1, ItemStatus status = ItemStatus.done}) =>
        RunItem(loop: 'each', loopSeq: loopSeq, index: index, status: status);

    test('keeps the latest loop entry, counts the done, and puts a batch in its place', () {
      final WorkflowRun run = WorkflowRun(
        summary: const RunSummary(
          id: 'r',
          workflowName: 'w',
          status: RunStatus.running,
          cost: RunCost(amount: '0', unit: 'USD'),
        ),
        steps: const <RunStep>[
          RunStep(seq: 1, step: 'each', status: StepStatus.succeeded),
          RunStep(seq: 2, step: 'work', status: StepStatus.succeeded, itemIndex: 0),
          RunStep(seq: 3, step: 'each', status: StepStatus.running),
          RunStep(seq: 4, step: 'work', status: StepStatus.running, itemIndex: 0),
        ],
        items: <RunItem>[
          batch(0),
          batch(0, loopSeq: 3, status: ItemStatus.running),
          batch(1, loopSeq: 3),
        ],
      );

      expect(run.batches.map((RunItem item) => item.loopSeq), <int>[3, 3]);
      expect(run.progress, const RunProgress(done: 1, total: 2));
      expect(run.stepsOf(run.items.first).map((RunStep step) => step.seq), <int>[2]);
      expect(run.stepsOf(run.items[1]).map((RunStep step) => step.seq), <int>[4]);
      expect(run.items[1].atWork, isTrue);
      expect(batch(0).durationAt(DateTime.utc(2030)), isNull);

      final WorkflowRun moved = run.withItemOf(batch(1, loopSeq: 3, status: ItemStatus.failed));
      expect(moved.items.last.status, ItemStatus.failed);
      expect(moved.withItemOf(batch(2, loopSeq: 2)).items.map((RunItem i) => i.loopSeq), <int>[
        1,
        2,
        3,
        3,
      ]);
      expect(ItemControl.skip.asked && ItemControl.retry.asked, isTrue);
      expect(ItemControl.takeover.asked, isFalse);
      expect(const RunVerification(passed: true, summary: '  ').headline, isNull);
      expect(const RunCommit(sha: 'abc', branch: 'b').short, 'abc');
    });
  });

  group('the body of a run of a model', () {
    test('leaves out the budget and the time when not given', () {
      expect(templateBodyOf(const TemplateRequest(workspace: '/w')), <String, Object?>{
        'inputs': <String, Object>{},
        'workspace': '/w',
        'autonomy': 'balanced',
        'commit': 'perItem',
      });
    });
  });

  test('says two of each entity apart by what they hold', () {
    const RunHandoff note = RunHandoff(status: 'done', summary: 's');
    expect(note, const RunHandoff(status: 'done', summary: 's'));
    expect(note, isNot(const RunHandoff(status: 'partial', summary: 's')));
    expect(
      const RunItem(loop: 'l', loopSeq: 1, index: 0, status: ItemStatus.done, handoff: note),
      isNot(const RunItem(loop: 'l', loopSeq: 1, index: 0, status: ItemStatus.done)),
    );
    expect(const RunProgress(done: 1, total: 2), isNot(const RunProgress(done: 2, total: 2)));
    expect(
      const RunVerification(passed: true, summary: 'a'),
      isNot(const RunVerification(passed: false, summary: 'a')),
    );
    expect(const RunCommit(sha: 'a', branch: 'b'), isNot(const RunCommit(sha: 'a', branch: 'c')));
    const TemplateInput spec = TemplateInput(
      name: 'spec',
      type: TemplateInputType.path,
      labelKey: 'k',
    );
    expect(
      spec,
      isNot(const TemplateInput(name: 'spec', type: TemplateInputType.text, labelKey: 'k')),
    );
    expect(
      const WorkflowTemplate(id: 'a', titleKey: 't', descriptionKey: 'd'),
      isNot(const WorkflowTemplate(id: 'a', titleKey: 't', descriptionKey: 'd', available: false)),
    );
    expect(
      const TemplateRequest(workspace: '/w'),
      isNot(const TemplateRequest(workspace: '/w', timeout: '1h')),
    );
    expect(
      const RunError(kind: 'timeout', cause: 'a'),
      isNot(const RunError(kind: 'timeout', cause: 'b')),
    );
    expect(
      const RunStep(seq: 1, step: 's', status: StepStatus.failed, cost: '1'),
      isNot(const RunStep(seq: 1, step: 's', status: StepStatus.failed, cost: '2')),
    );
  });
}
