/// The folder the share sheet reads, for the files of runs (plan 33, B-24): the share folder of
/// plan 18 (D-19) — the one the Android `FileProvider` serves, so no manifest changes.
library;

import 'dart:io';

import 'package:remote_claude/core/logging/app_logger.dart';
import 'package:remote_claude/core/logging/log_operations.dart';
import 'package:remote_claude/features/diagnostics/data/engines/share_folder.dart';
import 'package:remote_claude/features/workflow/domain/ports/run_files.dart';

class ShareFolderRunFiles implements RunShareFolder {
  const ShareFolderRunFiles(this._folder, this._logger);

  final ShareFolder _folder;
  final AppLogger _logger;

  @override
  Future<String> fresh(String name) => _folder.fresh(name);

  @override
  Future<void> discard(String path) async {
    try {
      final File file = File(path);
      if (file.existsSync()) {
        await file.delete();
      }
    } on FileSystemException catch (error) {
      // The next share empties the folder anyway.
      _logger.debug(
        'a file of a run could not be deleted',
        op: LogOp.workflowRunShare,
        fields: <String, Object?>{'error': error.message},
      );
    }
  }
}
