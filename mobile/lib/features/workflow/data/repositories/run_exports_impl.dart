/// The export of a run as a file, through the workflows' edge of the backend (plan 33, B-25).
library;

import 'package:remote_claude/core/network/api_client.dart';
import 'package:remote_claude/features/files/domain/entities/download.dart';
import 'package:remote_claude/features/workflow/data/datasources/workflow_api_data_source.dart';
import 'package:remote_claude/features/workflow/domain/ports/run_files.dart';

class RunExportsImpl implements RunExports {
  const RunExportsImpl(this._api);

  final WorkflowApiDataSource _api;

  @override
  Future<bool> download(
    String runId,
    RunShareFormat format, {
    required String into,
    required DownloadProgress onProgress,
    required DownloadCancel cancel,
  }) {
    final TransferCancel transfer = TransferCancel();
    cancel.onCancel(transfer.cancel);
    return _api.export(runId, format.wire, (
      into: into,
      onProgress: (int received, int total) => onProgress(received, total < 0 ? null : total),
      cancel: transfer,
    ));
  }
}
