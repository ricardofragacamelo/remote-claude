/// The project the chained work of plan 34 runs on, from the app's side (B-39).
///
/// The files are the ones of `e2e/fixtures/chained-project/`, compiled in by the runner — a device
/// has no repository to read them from — and sent to a folder of the test's own through the API, as
/// the browser's explorer would: the device has no access to the machine's disk. Here the folder is
/// not a repository, so a run commits nothing and works the same (plan 34, S-109). The rules a run
/// needs are granted as the rules screen grants them, and taken back once the test is over.
library;

import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/core/config/app_config.dart';

import 'e2e_environment.dart';
import 'signed_in_app.dart';

/// The files of the project, by name, as compiled in.
Map<String, String> _files() {
  final Object? files = compiledIn('chained-project');
  if (files is! Map<String, Object?>) {
    throw StateError('e2e/fixtures/chained-project/ was not compiled in');
  }
  return files.cast<String, String>();
}

/// A folder of the test holding the project, with the rules its runs need.
class ChainedProject {
  ChainedProject._(this._app, this._person, this.root, this.name);

  /// Makes the project in a folder of its own, `answer.txt` holding [answer], opened as a tab — the
  /// form of a model offers the folders open — and removed with its rules once the test is over.
  static Future<ChainedProject> make(
    SignedInApp app,
    BuildConfig config, {
    required String name,
    String answer = '41',
  }) async {
    final String root = await app.browser.firstWorkspace();
    final String folder = 'e2e-chained-$name-${DateTime.now().microsecondsSinceEpoch}';
    final ChainedProject project = ChainedProject._(
      app,
      backendAsThePerson(config, app.accessToken),
      root,
      folder,
    );
    await app.browser.makeFolder(root, folder);
    addTearDown(project._forget);
    await app.browser.upload(project.path, <String, Uint8List>{
      for (final MapEntry<String, String> file in <String, String>{
        ..._files(),
        'answer.txt': '$answer\n',
      }.entries)
        file.key: utf8.encode(file.value),
    });
    await app.browser.openFolder(project.path);
    await project._allow('shell(node check.mjs)');
    await project._allow('file.write(**)');
    return project;
  }

  final SignedInApp _app;
  final Dio _person;
  final List<String> _rules = <String>[];

  /// The root of the allowlist the project is made in.
  final String root;

  /// The name of the project's folder, inside [root].
  final String name;

  /// Where the project is.
  String get path => '$root/$name';

  /// Allows [pattern] in the project, as the rules screen grants it.
  Future<void> _allow(String pattern) async {
    _rules.add((await _app.browser.grantRule(pattern, project: path))['id']! as String);
  }

  /// The newest run of the person, whole — the one the form of a model just started.
  Future<Map<String, Object?>> newestRun() async {
    final Response<Map<String, Object?>> page = await _person.get<Map<String, Object?>>(
      '/workflow-runs',
    );
    final List<Object?> items = page.data!['items']! as List<Object?>;
    final String id = (items.first! as Map<String, Object?>)['id']! as String;
    return run(id);
  }

  /// One run, whole, as run@1.
  Future<Map<String, Object?>> run(String runId) async => (await _person.get<Map<String, Object?>>(
    '/workflow-runs/${Uri.encodeComponent(runId)}',
  )).data!;

  /// The run [runId], once it is [status].
  Future<Map<String, Object?>> settled(String runId, String status) async {
    for (int tries = 0; tries < 120; tries += 1) {
      final Map<String, Object?> found = await run(runId);
      if (found['status'] == status) {
        return found;
      }
      await Future<void>.delayed(const Duration(milliseconds: 500));
    }
    throw StateError('run $runId never became $status');
  }

  Future<void> _forget() async {
    for (final String id in _rules) {
      await _person.delete<Object?>(
        '/permission-rules/${Uri.encodeComponent(id)}',
        options: Options(validateStatus: (int? status) => status != null && status < 500),
      );
    }
    await _app.browser.closeFolder(path);
    await _app.browser.removeFolder(root, name);
  }
}

/// The statuses of the batches of [run], in order.
List<String> batchStatuses(Map<String, Object?> run) => <String>[
  for (final Object? item in run['items']! as List<Object?>)
    (item! as Map<String, Object?>)['status']! as String,
];
