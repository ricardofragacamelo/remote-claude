/// Wiring of the workflow feature: its composition root.
///
/// Same reason as the auth feature's — see `auth_providers.dart`.
library;

import 'package:remote_claude/core/network/api_client_provider.dart';
import 'package:remote_claude/core/network/socket_feed.dart';
import 'package:remote_claude/features/workflow/data/datasources/workflow_api_data_source.dart';
import 'package:remote_claude/features/workflow/data/datasources/workflow_ws_data_source.dart';
import 'package:remote_claude/features/workflow/data/repositories/workflow_repository_impl.dart';
import 'package:remote_claude/features/workflow/domain/repositories/workflow_feed.dart';
import 'package:remote_claude/features/workflow/domain/repositories/workflow_repository.dart';
import 'package:remote_claude/core/logging/logger_provider.dart';
import 'package:remote_claude/features/diagnostics/diagnostics_providers.dart';
import 'package:remote_claude/features/files/files_providers.dart';
import 'package:remote_claude/features/workflow/data/engines/share_folder_run_files.dart';
import 'package:remote_claude/features/workflow/data/repositories/run_exports_impl.dart';
import 'package:remote_claude/features/workflow/domain/usecases/share_run.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

part 'workflow_providers.g.dart';

/// The workflows' edge of the backend.
@Riverpod(keepAlive: true)
WorkflowApiDataSource workflowApiDataSource(Ref ref) =>
    HttpWorkflowApiDataSource(ref.watch(apiClientProvider));

/// The workflow repository.
@Riverpod(keepAlive: true)
WorkflowRepository workflowRepository(Ref ref) =>
    WorkflowRepositoryImpl(ref.watch(workflowApiDataSourceProvider));

/// The runs' edge of the socket — one per connection, gone with it.
@Riverpod(keepAlive: true)
WorkflowFeed workflowWsDataSource(Ref ref) =>
    socketFeedOf<WorkflowWsDataSource>(ref, WorkflowWsDataSource.new);

/// Sharing a run as a file (plan 33, B-24): the export, the folder of the share sheet of plan 18,
/// its sheet, and the "save as" of plan 25 where there is no sheet (D-19, D-22).
@riverpod
ShareRun shareRun(Ref ref) => ShareRun(
  RunExportsImpl(ref.watch(workflowApiDataSourceProvider)),
  ShareFolderRunFiles(ref.watch(shareFolderProvider), ref.watch(appLoggerProvider)),
  ref.watch(sharerProvider),
  ref.watch(fileSaverProvider),
);
