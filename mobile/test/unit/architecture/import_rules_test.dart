@TestOn('vm')
@Timeout(Duration(minutes: 3))
library;

import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// Files written into `lib/` for the length of one test, each violating exactly one rule.
///
/// A rule that nobody has watched fail is a rule nobody knows is connected. The backend and the
/// web front learned this the hard way — two tools reported success without inspecting a single
/// file — so every rule here is proved by a deliberate violation.
const Map<String, String> violations = <String, String>{
  'lib/features/session/domain/entities/_arch_flutter.dart':
      "import 'package:flutter/material.dart';\n",
  'lib/features/session/domain/entities/_arch_http.dart': "import 'package:dio/dio.dart';\n",
  'lib/features/session/domain/entities/_arch_riverpod.dart':
      "import 'package:riverpod_annotation/riverpod_annotation.dart';\n",
  'lib/features/session/domain/entities/_arch_riverpod_flutter.dart':
      "import 'package:flutter_riverpod/flutter_riverpod.dart';\n",
  'lib/features/session/domain/entities/_arch_socket.dart':
      "import 'package:web_socket_channel/web_socket_channel.dart';\n",
  'lib/features/session/presentation/pages/_arch_reaches_data.dart':
      "import 'package:remote_claude/features/session/data/mappers/pong_mapper.dart';\n",
  'lib/features/session/presentation/pages/_arch_cross_feature.dart':
      "import 'package:remote_claude/features/auth/domain/entities/auth_session.dart';\n",
  'lib/features/auth/presentation/pages/_arch_cross_feature.dart':
      "import 'package:remote_claude/features/session/domain/entities/pong.dart';\n",
  'lib/core/network/_arch_core_knows_features.dart':
      "import 'package:remote_claude/features/session/domain/entities/pong.dart';\n",
  'lib/features/session/presentation/pages/_arch_session_knows_transcript.dart':
      "import 'package:remote_claude/features/transcript/transcript.dart';\n",
  'lib/features/transcript/presentation/pages/_arch_transcript_reaches_session.dart':
      "import 'package:remote_claude/features/session/domain/entities/history_page.dart';\n",
  'lib/features/workspace/presentation/pages/_arch_workspace_reaches_transcript.dart':
      "import 'package:remote_claude/features/transcript/domain/entities/conversation_summary.dart';\n",
  // Plan 25, B-07: the file browser, and an inside of it for the others to reach for (S-11).
  'lib/features/files/domain/_arch_files_inside.dart': 'const int archInside = 0;\n',
  'lib/features/session/presentation/pages/_arch_session_reaches_files.dart':
      "import 'package:remote_claude/features/files/domain/_arch_files_inside.dart';\n",
  'lib/features/workspace/presentation/pages/_arch_workspace_reaches_files.dart':
      "import 'package:remote_claude/features/files/domain/_arch_files_inside.dart';\n",
  'lib/features/files/presentation/_arch_files_knows_session.dart':
      "import 'package:remote_claude/features/session/session.dart';\n",
  'lib/features/files/presentation/_arch_files_knows_workspace.dart':
      "import 'package:remote_claude/features/workspace/workspace.dart';\n",
  'lib/features/files/presentation/_arch_files_reaches_permission.dart':
      "import 'package:remote_claude/features/permission/domain/entities/permission_queue.dart';\n",
  // Plan 32, F8: the workflows, reached through their barrel, and reaching neither feature that
  // opens them.
  'lib/features/workflow/domain/_arch_workflow_inside.dart': 'const int archWorkflow = 0;\n',
  'lib/features/session/presentation/pages/_arch_session_reaches_workflow.dart':
      "import 'package:remote_claude/features/workflow/domain/_arch_workflow_inside.dart';\n",
  'lib/features/workspace/presentation/pages/_arch_workspace_reaches_workflow.dart':
      "import 'package:remote_claude/features/workflow/domain/_arch_workflow_inside.dart';\n",
  'lib/features/workflow/presentation/_arch_workflow_knows_session.dart':
      "import 'package:remote_claude/features/session/session.dart';\n",
  'lib/features/workflow/presentation/_arch_workflow_knows_workspace.dart':
      "import 'package:remote_claude/features/workspace/workspace.dart';\n",
  // Plan 28, B-40 (S-116): `engines/` is empty, and the rules refuse the import all the same — an
  // extension written into it, reached by the core, by a feature, and by another extension.
  'lib/engines/other/_arch_engine_inside.dart': 'const int archEngine = 0;\n',
  'lib/core/network/_arch_core_knows_engines.dart':
      "import 'package:remote_claude/engines/other/_arch_engine_inside.dart';\n",
  'lib/features/session/presentation/pages/_arch_feature_knows_engines.dart':
      "import 'package:remote_claude/engines/other/_arch_engine_inside.dart';\n",
  'lib/engines/claude/_arch_engine_knows_another.dart':
      "import 'package:remote_claude/engines/other/_arch_engine_inside.dart';\n",
};

/// The rule each violation is expected to trip.
const Map<String, String> expectedRules = <String, String>{
  '_arch_flutter.dart': 'domain_is_pure_flutter',
  '_arch_http.dart': 'domain_is_pure_http',
  '_arch_riverpod.dart': 'domain_is_pure_riverpod',
  '_arch_riverpod_flutter.dart': 'domain_is_pure_riverpod_flutter',
  '_arch_socket.dart': 'domain_is_pure_socket',
  '_arch_reaches_data.dart': 'presentation_cannot_reach_data',
  '_arch_core_knows_features.dart': 'core_cannot_import_features',
  // The history is two features, and the one the other imports never imports it back.
  '_arch_session_knows_transcript.dart': 'session_never_imports_transcript',
  '_arch_transcript_reaches_session.dart': 'no_cross_feature_internals_session_from_transcript',
  '_arch_workspace_reaches_transcript.dart': 'no_cross_feature_internals_transcript',
  // The file browser is reached through its barrel, and reaches neither screen it opens from.
  '_arch_session_reaches_files.dart': 'no_cross_feature_internals_files_from_session',
  '_arch_workspace_reaches_files.dart': 'no_cross_feature_internals_files_from_workspace',
  '_arch_files_knows_session.dart': 'files_never_imports_session',
  '_arch_files_knows_workspace.dart': 'files_never_imports_workspace',
  '_arch_files_reaches_permission.dart': 'no_cross_feature_internals_permission_from_files',
  // The workflows are reached through their barrel, and reach neither screen they open from.
  '_arch_session_reaches_workflow.dart': 'no_cross_feature_internals_workflow_from_session',
  '_arch_workspace_reaches_workflow.dart': 'no_cross_feature_internals_workflow_from_workspace',
  '_arch_workflow_knows_session.dart': 'workflow_never_imports_session',
  '_arch_workflow_knows_workspace.dart': 'workflow_never_imports_workspace',
  // The three rings of ADR-025, with `engines/` empty (S-116).
  '_arch_core_knows_engines.dart': 'core_cannot_import_engines',
  '_arch_feature_knows_engines.dart': 'features_cannot_import_engines',
  '_arch_engine_knows_another.dart': 'engines_are_isolated',
};

/// The first ancestor of [file] that does not exist yet — what writing it creates, and what the
/// test removes again, so a probe under `engines/` leaves that folder as empty as it found it.
Directory? firstMissing(File file) {
  Directory? missing;
  for (Directory dir = file.parent; !dir.existsSync(); dir = dir.parent) {
    missing = dir;
  }
  return missing;
}

Future<ProcessResult> runImportLint() =>
    Process.run('dart', <String>['run', 'import_lint'], workingDirectory: Directory.current.path);

void main() {
  test('the import rules pass over the code as it stands', () async {
    final ProcessResult result = await runImportLint();

    expect(result.exitCode, 0, reason: '${result.stdout}');
  });

  test('every rule refuses the import it exists to refuse', () async {
    for (final MapEntry<String, String> entry in violations.entries) {
      final Directory? created = firstMissing(File(entry.key));
      if (created != null) {
        addTearDown(() {
          if (created.existsSync()) {
            created.deleteSync(recursive: true);
          }
        });
      }
      final File file = File(entry.key)..createSync(recursive: true);
      file.writeAsStringSync(
        '// A deliberate violation. Written by a test, deleted by it.\n'
        '${entry.value}',
      );
      addTearDown(() {
        if (file.existsSync()) {
          file.deleteSync();
        }
      });
    }

    final ProcessResult result = await runImportLint();
    final String output = '${result.stdout}';

    for (final MapEntry<String, String> rule in expectedRules.entries) {
      expect(output, contains(rule.value), reason: 'rule ${rule.value} did not fire');
    }

    // Both directions of the cross-feature ban, which share no file name.
    expect(output, contains('no_cross_feature_internals_auth'));
    expect(output, contains('no_cross_feature_internals_session'));
  });
  test('the analyzer refuses print() and dynamic, the Dart halves of S-68 and S-69', () async {
    final File file = File('lib/_arch_analyzer_probe.dart')..createSync(recursive: true);
    addTearDown(() {
      if (file.existsSync()) {
        file.deleteSync();
      }
    });

    file.writeAsStringSync(
      '// A deliberate violation. Written by a test, deleted by it.\nvoid probe(dynamic anything) {\n  print(anything);\n}\n',
    );

    final ProcessResult result = await Process.run('flutter', <String>[
      'analyze',
    ], workingDirectory: Directory.current.path);

    expect(result.exitCode, isNot(0));
    expect('${result.stdout}', contains('avoid_print'));
  });
}
