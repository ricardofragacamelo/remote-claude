/// The workflows of plan 32's suite (B-46), from the app's side of the run.
///
/// The same doors the Playwright suite goes through when what a scenario proves is something else
/// (`e2e/fixtures/workflows.ts`): saving, turning on and running a workflow through the API, as a
/// browser of the same person — reached the way the app reaches the backend, through the web of the
/// stack under `/api`. The texts are the examples of `e2e/fixtures/workflows/`, compiled in by the
/// runner: on a device there is no repository to read them from.
library;

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/core/config/app_config.dart';

import 'e2e_environment.dart';

/// The text of the example [name] of `e2e/fixtures/workflows/`, as a person wrote it.
String workflowExample(String name) {
  final Object? examples = compiledIn('workflow-examples');
  final Object? text = examples is Map<String, Object?> ? examples[name] : null;

  if (text is! String) {
    throw StateError('e2e/fixtures/workflows/$name.yaml was not compiled in');
  }
  return text;
}

/// A workflow saved through the API: its id, its name and the hash of its latest version.
typedef SavedWorkflow = ({String id, String name, String contentHash});

/// Saves, turns on and runs workflows of one person, and reads back what came of them.
class WorkflowsDoor {
  WorkflowsDoor(BuildConfig build, {required String accessToken})
    : _browser = backendAsThePerson(build, accessToken);

  final Dio _browser;

  /// A door to the workflows of the person of [accessToken], with none of them now — nor after the
  /// test, whatever it leaves.
  static Future<WorkflowsDoor> emptied(BuildConfig config, String accessToken) async {
    final WorkflowsDoor door = WorkflowsDoor(config, accessToken: accessToken);
    await door.forget();
    addTearDown(door.forget);
    return door;
  }

  /// Every workflow of the person deleted, and the global switch on — each test starts with none. A
  /// workflow left on would start runs in the tests after it; the switch left off would hold them.
  Future<void> forget() async {
    await _browser.put<Object?>('/workflows/pause', data: <String, Object?>{'paused': false});
    final Response<Map<String, Object?>> list = await _browser.get<Map<String, Object?>>(
      '/workflows',
    );
    for (final String id in idsOf(list.data!)) {
      await _browser.delete<Object?>(
        '/workflows/${Uri.encodeComponent(id)}',
        options: Options(validateStatus: (int? status) => status == 204 || status == 404),
      );
    }
  }

  /// Saves [text] as a new workflow — version 1, inactive.
  Future<SavedWorkflow> create(String text) async => _saved(
    (await _browser.post<Map<String, Object?>>(
      '/workflows',
      data: <String, Object?>{'yaml': text},
    )).data!,
  );

  /// Saves [text] as a new workflow and turns version 1 on, as reviewed on the web.
  Future<SavedWorkflow> active(String text) async {
    final SavedWorkflow workflow = await create(text);
    await _browser.post<Object?>(
      '/workflows/${Uri.encodeComponent(workflow.id)}/activation',
      data: <String, Object?>{'version': 1, 'contentHash': workflow.contentHash},
    );
    return workflow;
  }

  /// Saves [text] as the next version of [workflowId], over the version [read] — as an editor of
  /// the web does.
  Future<void> saveVersion(String workflowId, String text, {required int read}) =>
      _browser.put<Object?>(
        '/workflows/${Uri.encodeComponent(workflowId)}',
        data: <String, Object?>{'yaml': text},
        options: Options(headers: <String, Object?>{'if-match': '"$read"'}),
      );

  /// Runs [workflowId] by hand, with nothing filled in: the run it started.
  Future<String> start(String workflowId) async {
    final Response<Map<String, Object?>> started = await _browser.post<Map<String, Object?>>(
      '/workflows/${Uri.encodeComponent(workflowId)}/runs',
      data: <String, Object?>{'inputs': <String, Object?>{}},
    );
    final Object? runId = started.data!['runId'];
    if (runId is! String) {
      throw StateError('the run of $workflowId was held, not started: ${started.data}');
    }
    return runId;
  }

  /// One workflow, whole: `GET /workflows/:id`.
  Future<Map<String, Object?>> detail(String workflowId) async =>
      (await _browser.get<Map<String, Object?>>(
        '/workflows/${Uri.encodeComponent(workflowId)}',
      )).data!;

  /// One run, whole, as run@1.
  Future<Map<String, Object?>> run(String runId) async => (await _browser.get<Map<String, Object?>>(
    '/workflow-runs/${Uri.encodeComponent(runId)}',
  )).data!;

  /// A run drawn on its flow, as the web reads it (plan 36, B-22): `GET /workflow-runs/:id/graph`.
  Future<Map<String, Object?>> graph(String runId) async =>
      (await _browser.get<Map<String, Object?>>(
        '/workflow-runs/${Uri.encodeComponent(runId)}/graph',
      )).data!;

  /// The ids of the runs of [workflowId], newest first.
  Future<List<String>> runsOf(String workflowId) async {
    final Response<Map<String, Object?>> page = await _browser.get<Map<String, Object?>>(
      '/workflow-runs',
      queryParameters: <String, Object?>{'workflowId': workflowId},
    );
    return idsOf(page.data!);
  }

  /// Waits until [runId] is [status] — a run of the examples ends in seconds.
  Future<void> until(String runId, String status) async {
    for (int tries = 0; tries < 60; tries += 1) {
      if ((await run(runId))['status'] == status) {
        return;
      }
      await Future<void>.delayed(const Duration(milliseconds: 500));
    }
    throw StateError('run $runId never became $status');
  }

  /// Imports [text] — the record of a run of another installation — as a browser would (plan 33): the
  /// run it created, or the one it already is.
  Future<void> importRun(String text) async {
    await _browser.post<Object?>(
      '/workflow-runs/import',
      data: FormData.fromMap(<String, Object?>{
        'file': MultipartFile.fromString(text, filename: 'alone.run.yaml'),
      }),
      options: Options(validateStatus: (int? status) => status == 201 || status == 409),
    );
  }

  /// The facts of the person's trail of [kind], newest first. The route filters by a prefix of two
  /// segments at most — `workflow.run` — and the exact kind is kept here.
  Future<List<String>> trailKinds(String kind) async {
    final String prefix = kind.split('.').take(2).join('.');
    final Response<Map<String, Object?>> page = await _browser.get<Map<String, Object?>>(
      '/audit-events',
      queryParameters: <String, Object?>{'kind': prefix, 'limit': 100},
    );
    return <String>[
      for (final Object? item in page.data!['events']! as List<Object?>)
        if ((item! as Map<String, Object?>)['kind'] == kind) kind,
    ];
  }

  static SavedWorkflow _saved(Map<String, Object?> detail) => (
    id: detail['id']! as String,
    name: detail['name']! as String,
    contentHash:
        ((detail['latest']! as Map<String, Object?>)['head']!
                as Map<String, Object?>)['contentHash']!
            as String,
  );
}
