/// The workflows and their runs, as the app needs them (plan 32, B-40).
library;

import 'package:remote_claude/features/workflow/domain/entities/run_batch.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_item.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_run.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_template.dart';

/// What the screens ask of the workflows.
abstract interface class WorkflowRepository {
  /// The workflows of the person, and where the global switch stands.
  Future<WorkflowList> list();

  /// One workflow, with its active and its last activation.
  Future<WorkflowDetail> detail(String id);

  /// The inputs version [version] of [id] asks a run by hand for.
  Future<List<RunInput>> inputsOf(String id, int version);

  /// Turns [activation] of [id] on — only ever one already reviewed (D-34).
  Future<void> activate(String id, WorkflowActivation activation);

  /// Turns [id] off.
  Future<void> deactivate(String id);

  /// The global switch; where it stands after.
  Future<WorkflowList> setPaused(WorkflowList list, {required bool paused});

  /// A run by hand of the active version of [id]: [values] as the form holds them, read as each of
  /// [inputs] asks.
  Future<RunStart> start(String id, List<RunInput> inputs, Map<String, String> values);

  /// The runs of the person — the first page, newest first.
  Future<List<RunSummary>> runs();

  /// One run, whole.
  Future<WorkflowRun> run(String id);

  /// Applies [control] to run [id]; the run's head as it is now.
  Future<RunSummary> control(String id, RunControl control);

  /// Applies the remediation [action] to the error of the entry [errorSeq] of run [id].
  Future<RunSummary> remedy(String id, {required int errorSeq, required String action});

  /// The models of the product (plan 34, B-34).
  Future<List<WorkflowTemplate>> templates();

  /// A run of model [id]: [key] names this request — sent again, it answers the same run (S-201).
  Future<RunStart> startTemplate(String id, TemplateRequest request, String key);

  /// A control of batch [index] of run [id] — `retry` with its commit taken back, when asked.
  Future<RunSummary> controlItem(
    String id,
    int index,
    ItemControl control, {
    bool revertCommit = false,
  });

  /// A remediation that asks for more: the guidance of `retryWithGuidance`, the rule of
  /// `grantRuleAndRetry` (plan 34, B-35).
  Future<RunSummary> remedyWith(
    String id, {
    required int errorSeq,
    required String action,
    String? text,
    String? rulePattern,
  });

  /// The log [name] of run [id] (plan 34, B-35).
  Future<RunEvidenceText> log(String id, String name);

  /// The diff of batch [item] of run [id], or of its whole branch (`null`).
  Future<RunEvidenceText> diff(String id, int? item);
}
