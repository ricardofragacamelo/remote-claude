/// The workflow repository: the routes of the workflows and their runs, as the entities the screens
/// draw. A body this build cannot read is an unexpected failure; a refusal is the server's own.
library;

import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/features/workflow/data/datasources/workflow_api_data_source.dart';
import 'package:remote_claude/features/workflow/data/mappers/workflow_mapper.dart';
import 'package:remote_claude/features/workflow/data/mappers/workflow_run_mapper.dart';
import 'package:remote_claude/features/workflow/data/mappers/workflow_template_mapper.dart';
import 'package:remote_claude/features/workflow/domain/entities/run_batch.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_item.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_run.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_template.dart';
import 'package:remote_claude/features/workflow/domain/repositories/workflow_repository.dart';

T _read<T>(T? value) => value ?? (throw const UnexpectedFailure(traceId: unknownTraceId));

/// [WorkflowRepository] over the backend's HTTP API.
class WorkflowRepositoryImpl implements WorkflowRepository {
  const WorkflowRepositoryImpl(this._api);

  final WorkflowApiDataSource _api;

  @override
  Future<WorkflowList> list() async => _read(workflowListFrom(await _api.list()));

  @override
  Future<WorkflowDetail> detail(String id) async =>
      _read(workflowDetailFrom(await _api.detail(id)));

  @override
  Future<List<RunInput>> inputsOf(String id, int version) async =>
      _read(runInputsFrom(await _api.version(id, version)));

  @override
  Future<void> activate(String id, WorkflowActivation activation) async {
    await _api.activate(id, <String, Object?>{
      'version': activation.version,
      'contentHash': activation.contentHash,
    });
  }

  @override
  Future<void> deactivate(String id) => _api.deactivate(id);

  @override
  Future<WorkflowList> setPaused(WorkflowList list, {required bool paused}) async =>
      _read(pausedFrom(await _api.pause(<String, Object?>{'paused': paused}), list));

  @override
  Future<RunStart> start(String id, List<RunInput> inputs, Map<String, String> values) async =>
      _read(runStartFrom(await _api.start(id, runBodyOf(inputs, values))));

  @override
  Future<List<RunSummary>> runs() async => _read(runPageFrom(await _api.runs()));

  @override
  Future<WorkflowRun> run(String id) async => _read(workflowRunFrom(await _api.run(id)));

  @override
  Future<RunSummary> control(String id, RunControl control) async =>
      _read(controlAnswerFrom(await _api.control(id, control.wire)));

  @override
  Future<RunSummary> remedy(String id, {required int errorSeq, required String action}) async =>
      _read(
        controlAnswerFrom(
          await _api.remedy(id, <String, Object?>{'error': errorSeq, 'action': action}),
        ),
      );

  @override
  Future<List<WorkflowTemplate>> templates() async => _read(templatesFrom(await _api.templates()));

  @override
  Future<RunStart> startTemplate(String id, TemplateRequest request, String key) async =>
      _read(runStartFrom(await _api.startTemplate(id, templateBodyOf(request), key)));

  @override
  Future<RunSummary> controlItem(
    String id,
    int index,
    ItemControl control, {
    bool revertCommit = false,
  }) async => _read(
    controlAnswerFrom(
      await _api.controlItem(
        id,
        index,
        control.name,
        revertCommit ? <String, Object?>{'revertCommit': true} : const <String, Object?>{},
      ),
    ),
  );

  @override
  Future<RunSummary> remedyWith(
    String id, {
    required int errorSeq,
    required String action,
    String? text,
    String? rulePattern,
  }) async => _read(
    controlAnswerFrom(
      await _api.remedy(id, <String, Object?>{
        'error': errorSeq,
        'action': action,
        'text': ?text,
        if (rulePattern != null)
          'rule': <String, Object?>{'pattern': rulePattern, 'scope': 'project'},
      }),
    ),
  );

  @override
  Future<RunEvidenceText> log(String id, String name) async =>
      _read(logFrom(await _api.log(id, name)));

  @override
  Future<RunEvidenceText> diff(String id, int? item) async =>
      _read(diffFrom(await _api.diff(id, item)));
}
