/// Sharing a run as a file (plan 33, B-24, B-25): the export downloaded into the folder of the share
/// sheet, handed to it — or to the "save as" where there is none —, and what was not shared deleted
/// in every ending.
library;

import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/features/diagnostics/domain/ports/sharer.dart';
import 'package:remote_claude/features/files/domain/entities/download.dart';
import 'package:remote_claude/features/files/domain/ports/file_saver.dart';
import 'package:remote_claude/features/workflow/domain/ports/run_files.dart';
import 'package:remote_claude/features/workflow/domain/usecases/share_run.dart';

/// An export that writes [bytes], stops when cancelled first, or refuses with [refusal].
class _Exports implements RunExports {
  _Exports({this.refusal, this.cancelFirst = false});

  final Failure? refusal;
  final bool cancelFirst;
  final List<String> asked = <String>[];

  @override
  Future<bool> download(
    String runId,
    RunShareFormat format, {
    required String into,
    required DownloadProgress onProgress,
    required DownloadCancel cancel,
  }) async {
    asked.add('$runId:${format.wire}');
    final Failure? refused = refusal;
    if (refused != null) {
      throw refused;
    }
    File(into).writeAsStringSync('the run');
    onProgress(7, 7);
    if (cancelFirst) {
      cancel.cancel();
    }
    return !cancel.cancelled;
  }
}

class _Folder implements RunShareFolder {
  _Folder(this.root);

  final Directory root;
  final List<String> discarded = <String>[];

  @override
  Future<String> fresh(String name) async => '${root.path}/$name';

  @override
  Future<void> discard(String path) async {
    discarded.add(path);
    final File file = File(path);
    if (file.existsSync()) {
      file.deleteSync();
    }
  }
}

class _Sharer implements Sharer {
  _Sharer(this.outcome);

  final ShareOutcome outcome;
  final List<String> files = <String>[];

  @override
  Future<ShareOutcome> shareFile({
    required String path,
    required String name,
    required String mimeType,
  }) async {
    files.add('$name:$mimeType:${File(path).readAsStringSync()}');
    return outcome;
  }

  @override
  Future<ShareOutcome> shareText({required String text, required String subject}) async => outcome;

  @override
  Future<ShareOutcome> shareContent({
    required String content,
    required String name,
    required String mimeType,
  }) async => outcome;
}

class _Saver implements FileSaver {
  _Saver(this.outcome);

  final SaveOutcome outcome;
  int asked = 0;

  @override
  Future<SaveOutcome> save({
    required String temporaryPath,
    required String name,
    required String mimeType,
  }) async {
    asked += 1;
    return outcome;
  }
}

void main() {
  late Directory root;

  setUp(() => root = Directory.systemTemp.createTempSync('share-run-'));
  tearDown(() => root.deleteSync(recursive: true));

  Future<(RunShareOutcome, _Folder)> share({
    _Exports? exports,
    ShareOutcome shared = const Shared(),
    SaveOutcome saved = const Saved(),
    RunShareFormat format = RunShareFormat.report,
    List<int?>? progress,
  }) async {
    final _Folder folder = _Folder(root);
    final RunShareOutcome outcome =
        await ShareRun(exports ?? _Exports(), folder, _Sharer(shared), _Saver(saved))(
          'run-1',
          format,
          onProgress: (int received, int? total) => progress?.add(total),
          cancel: DownloadCancel(),
        );
    return (outcome, folder);
  }

  test(
    'S-130 · hands the report to the sheet, and the file waits there for the app that takes it',
    () async {
      final List<int?> progress = <int?>[];
      final (RunShareOutcome outcome, _Folder folder) = await share(progress: progress);

      expect(outcome, isA<RunShared>());
      expect(progress, <int?>[7]);
      expect(folder.discarded, isEmpty);
      expect(File('${root.path}/workflow-run-run-1.md').existsSync(), isTrue);
    },
  );

  test('S-133 · the package goes as a zip', () async {
    final _Sharer sharer = _Sharer(const Shared());
    await ShareRun(_Exports(), _Folder(root), sharer, _Saver(const Saved()))(
      'run-1',
      RunShareFormat.bundle,
      onProgress: (int _, int? _) {},
      cancel: DownloadCancel(),
    );

    expect(sharer.files, <String>['workflow-run-run-1.zip:application/zip:the run']);
  });

  test('S-134 · a download cancelled deletes what arrived and opens no sheet', () async {
    final (RunShareOutcome outcome, _Folder folder) = await share(
      exports: _Exports(cancelFirst: true),
    );

    expect(outcome, isA<RunShareCancelled>());
    expect(folder.discarded, hasLength(1));
  });

  test(
    'S-135 · a refusal of the server is said by its code, and the temporary is deleted',
    () async {
      const Failure refusal = ServerFailure(
        code: 'INTERNAL_ERROR',
        messageKey: 'workflow.error.runExportUnrecorded',
        traceId: 't',
      );
      final (RunShareOutcome outcome, _Folder folder) = await share(
        exports: _Exports(refusal: refusal),
      );

      expect(
        outcome,
        isA<RunShareRefused>().having(
          (RunShareRefused r) => r.failure.code,
          'code',
          'INTERNAL_ERROR',
        ),
      );
      expect(folder.discarded, hasLength(1));
    },
  );

  test(
    'D-22 · with no sheet, the "save as" — saved, cancelled or not possible, and always deleted',
    () async {
      final (RunShareOutcome saved, _Folder one) = await share(
        shared: const ShareFailed('no share channel'),
      );
      final (RunShareOutcome cancelled, _) = await share(
        shared: const ShareFailed('x'),
        saved: const SaveCancelled(),
      );
      final (RunShareOutcome failed, _) = await share(
        shared: const ShareFailed('x'),
        saved: const SaveFailed('none'),
      );

      expect(saved, isA<RunSavedInstead>());
      expect(one.discarded, hasLength(1));
      expect(cancelled, isA<RunShareCancelled>());
      expect(
        failed,
        isA<RunShareUnavailable>().having((RunShareUnavailable u) => u.reason, 'reason', 'none'),
      );
    },
  );
}
