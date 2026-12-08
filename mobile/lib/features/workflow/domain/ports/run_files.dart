/// Where the app reads a run as a file, and where that file waits for the share sheet (plan 33,
/// B-24, B-25).
library;

import 'package:remote_claude/features/files/domain/entities/download.dart';

/// The forms the phone shares a run in: its report, and its package (plan 33, B-25).
enum RunShareFormat {
  report('md', 'text/markdown', 'md'),
  bundle('bundle', 'application/zip', 'zip');

  const RunShareFormat(this.wire, this.mimeType, this.extension);

  /// What `?format=` says.
  final String wire;
  final String mimeType;
  final String extension;
}

/// The export of a run, written as it arrives into a file — never whole in memory.
abstract interface class RunExports {
  /// Writes [runId] in [format] into [into]; `false` when [cancel] stopped it first.
  ///
  /// @throws [Failure] the server's refusal — `404`, the `500` of a trail that did not record
  Future<bool> download(
    String runId,
    RunShareFormat format, {
    required String into,
    required DownloadProgress onProgress,
    required DownloadCancel cancel,
  });
}

/// The folder a file waits in for the share sheet — the one the Android `FileProvider` serves.
abstract interface class RunShareFolder {
  /// A path for [name] in the folder, emptied of whatever waited before.
  Future<String> fresh(String name);

  /// Deletes [path]. Never throws.
  Future<void> discard(String path);
}
