/// Shares a run as a file (plan 33, B-24, B-25): its report or its package, downloaded into the
/// folder the share sheet reads, then handed to the sheet; where there is no sheet (iOS, D-22), the
/// "save as" of plan 25. What was downloaded and not shared is deleted in every ending — cancelled,
/// refused, saved, not saved (S-133…S-135). A shared file waits in that folder for the app that
/// receives it — which reads it after the sheet closed — until the next share empties it (plan 18,
/// D-53).
library;

import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/features/diagnostics/domain/ports/sharer.dart';
import 'package:remote_claude/features/files/domain/entities/download.dart';
import 'package:remote_claude/features/files/domain/ports/file_saver.dart';
import 'package:remote_claude/features/workflow/domain/ports/run_files.dart';

/// How sharing a run ended.
sealed class RunShareOutcome {
  const RunShareOutcome();
}

/// The sheet opened with it (S-130).
final class RunShared extends RunShareOutcome {
  const RunShared();
}

/// Saved where the person chose — the platform with no sheet (D-22).
final class RunSavedInstead extends RunShareOutcome {
  const RunSavedInstead();
}

/// The person stopped it — the download, or the "save as" — and nothing is said (S-131, S-134).
final class RunShareCancelled extends RunShareOutcome {
  const RunShareCancelled();
}

/// Neither the sheet nor the "save as" could take it (S-132).
final class RunShareUnavailable extends RunShareOutcome {
  const RunShareUnavailable(this.reason);

  /// The platform's words, for the log.
  final String reason;
}

/// The server refused the export — said by its code (S-135).
final class RunShareRefused extends RunShareOutcome {
  const RunShareRefused(this.failure);

  final Failure failure;
}

class ShareRun {
  const ShareRun(this._exports, this._folder, this._sharer, this._saver);

  final RunExports _exports;
  final RunShareFolder _folder;
  final Sharer _sharer;
  final FileSaver _saver;

  Future<RunShareOutcome> call(
    String runId,
    RunShareFormat format, {
    required DownloadProgress onProgress,
    required DownloadCancel cancel,
  }) async {
    final String name = 'workflow-run-$runId.${format.extension}';
    final String path = await _folder.fresh(name);
    final bool kept;
    try {
      kept = await _exports.download(
        runId,
        format,
        into: path,
        onProgress: onProgress,
        cancel: cancel,
      );
    } on Failure catch (failure) {
      await _folder.discard(path);
      return RunShareRefused(failure);
    }
    if (!kept) {
      await _folder.discard(path);
      return const RunShareCancelled();
    }
    final ShareOutcome shared = await _sharer.shareFile(
      path: path,
      name: name,
      mimeType: format.mimeType,
    );
    if (shared is Shared) {
      return const RunShared();
    }
    final SaveOutcome saved = await _saver.save(
      temporaryPath: path,
      name: name,
      mimeType: format.mimeType,
    );
    await _folder.discard(path);
    return switch (saved) {
      Saved() => const RunSavedInstead(),
      SaveCancelled() => const RunShareCancelled(),
      SaveFailed(:final String reason) => RunShareUnavailable(reason),
    };
  }
}
