/// A workflow repository a test drives: what each read answers, what each change was asked.
library;

import 'dart:async';

import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/features/workflow/domain/entities/run_batch.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_item.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_run.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_template.dart';
import 'package:remote_claude/features/workflow/domain/repositories/workflow_repository.dart';

const RunCost aCost = RunCost(amount: '0.10', unit: 'USD', budget: '1.00');

RunSummary aRunSummary({
  String id = 'run-1',
  RunStatus status = RunStatus.running,
  String? holdKind,
  DateTime? startedAt,
  String name = 'nightly',
  bool imported = false,
}) => RunSummary(
  id: id,
  workflowId: 'wf-1',
  workflowName: name,
  status: status,
  cost: aCost,
  startedAt: startedAt ?? DateTime.utc(2026, 12, 7, 10),
  durationMs: 65000,
  holdKind: holdKind,
  imported: imported,
);

WorkflowRun aRun({
  RunStatus status = RunStatus.running,
  List<RunStep>? steps,
  List<RunDecision> decisions = const <RunDecision>[],
  List<RunRemediation> remediations = const <RunRemediation>[],
  bool imported = false,
  ImportOrigin? importOrigin,
  RunRetention? retention,
  List<RunItem> items = const <RunItem>[],
}) => WorkflowRun(
  summary: aRunSummary(status: status, imported: imported),
  importOrigin: importOrigin,
  retention: retention,
  items: items,
  steps: steps ?? const <RunStep>[RunStep(seq: 1, step: 'review', status: StepStatus.succeeded)],
  decisions: decisions,
  remediations: remediations,
);

WorkflowItem aWorkflow({
  String id = 'wf-1',
  String name = 'nightly',
  int latestVersion = 1,
  int? activeVersion = 1,
  bool valid = true,
  WorkflowLastRun? lastRun,
  List<String> conflictsWith = const <String>[],
}) => WorkflowItem(
  id: id,
  name: name,
  latestVersion: latestVersion,
  activeVersion: activeVersion,
  valid: valid,
  lastRun: lastRun,
  conflictsWith: conflictsWith,
);

/// Answers what the test set, and records what it was asked.
class FakeWorkflowRepository implements WorkflowRepository {
  WorkflowList workflows = WorkflowList(items: <WorkflowItem>[aWorkflow()], paused: false, held: 0);

  /// What each detail answers, by id.
  final Map<String, WorkflowDetail> details = <String, WorkflowDetail>{};

  /// What the inputs of each `(id, version)` are.
  List<RunInput> inputs = const <RunInput>[];

  List<RunSummary> runList = <RunSummary>[aRunSummary()];

  /// What each run answers, by id.
  final Map<String, WorkflowRun> runById = <String, WorkflowRun>{'run-1': aRun()};

  /// What the next change throws, while set — then cleared.
  Object? changeFailure;

  /// What the next read throws, while set.
  Object? readFailure;

  /// What a run by hand answers.
  RunStart started = const RunStart(runId: 'run-9', held: false);

  /// Held open while a test looks at what is on its way.
  Completer<void>? gate;

  /// Every change asked, in words: `deactivate wf-1`, `control run-1 pause`…
  final List<String> calls = <String>[];

  int listReads = 0;
  int runsReads = 0;
  int runReads = 0;

  Future<void> _read() async {
    await gate?.future;
    final Object? thrown = readFailure;
    if (thrown != null) {
      throw thrown;
    }
  }

  Future<void> _change(String call) async {
    calls.add(call);
    await gate?.future;
    final Object? thrown = changeFailure;
    changeFailure = null;
    if (thrown != null) {
      throw thrown;
    }
  }

  @override
  Future<WorkflowList> list() async {
    listReads += 1;
    await _read();
    return workflows;
  }

  @override
  Future<WorkflowDetail> detail(String id) async {
    await _read();
    return details[id] ??
        (throw const ServerFailure(
          code: 'WORKFLOW_NOT_FOUND',
          messageKey: 'workflow.error.notFound',
          traceId: 't',
        ));
  }

  @override
  Future<List<RunInput>> inputsOf(String id, int version) async {
    await _read();
    calls.add('inputs $id $version');
    return inputs;
  }

  @override
  Future<void> activate(String id, WorkflowActivation activation) =>
      _change('activate $id ${activation.version} ${activation.contentHash}');

  @override
  Future<void> deactivate(String id) => _change('deactivate $id');

  @override
  Future<WorkflowList> setPaused(WorkflowList list, {required bool paused}) async {
    await _change('paused $paused');
    workflows = list.copyWith(paused: paused, held: paused ? 2 : 0);
    return workflows;
  }

  @override
  Future<RunStart> start(String id, List<RunInput> inputs, Map<String, String> values) async {
    await _change(
      'start $id ${values.entries.map((MapEntry<String, String> e) => '${e.key}=${e.value}').join(',')}',
    );
    return started;
  }

  @override
  Future<List<RunSummary>> runs() async {
    runsReads += 1;
    await _read();
    return runList;
  }

  @override
  Future<WorkflowRun> run(String id) async {
    runReads += 1;
    // What the server had when it was asked — a read held at the gate answers it, not what changed
    // while it was on its way.
    final WorkflowRun? asked = runById[id];
    await _read();
    return asked ??
        (throw const ServerFailure(
          code: 'WORKFLOW_RUN_NOT_FOUND',
          messageKey: 'workflow.error.runNotFound',
          traceId: 't',
        ));
  }

  @override
  Future<RunSummary> control(String id, RunControl control) async {
    await _change('control $id ${control.wire}');
    return aRunSummary(id: id, status: RunStatus.paused);
  }

  @override
  Future<RunSummary> remedy(String id, {required int errorSeq, required String action}) async {
    await _change('remedy $id $errorSeq $action');
    return aRunSummary(id: id);
  }

  /// The models `templates` answers (plan 34, B-34).
  List<WorkflowTemplate> templateList = <WorkflowTemplate>[aTemplate()];

  /// Every key a run of a model was asked with, in order.
  final List<String> keys = <String>[];

  /// What each run of a model was asked for.
  final List<TemplateRequest> templateRequests = <TemplateRequest>[];

  /// What a log or a diff answers, by its name or `diff <item>`.
  final Map<String, RunEvidenceText> evidence = <String, RunEvidenceText>{};

  @override
  Future<List<WorkflowTemplate>> templates() async {
    await _read();
    return templateList;
  }

  @override
  Future<RunStart> startTemplate(String id, TemplateRequest request, String key) async {
    keys.add(key);
    templateRequests.add(request);
    await _change(
      'template $id ${request.workspace} ${request.autonomy.name} ${request.commit.name} ${request.inputs}',
    );
    return started;
  }

  @override
  Future<RunSummary> controlItem(
    String id,
    int index,
    ItemControl control, {
    bool revertCommit = false,
  }) async {
    await _change('item $id $index ${control.name}${revertCommit ? ' revert' : ''}');
    return aRunSummary(id: id, status: RunStatus.paused);
  }

  @override
  Future<RunSummary> remedyWith(
    String id, {
    required int errorSeq,
    required String action,
    String? text,
    String? rulePattern,
  }) async {
    await _change('remedy $id $errorSeq $action ${text ?? rulePattern}');
    return aRunSummary(id: id);
  }

  @override
  Future<RunEvidenceText> log(String id, String name) async {
    await _read();
    return evidence[name] ??
        (throw const ServerFailure(
          code: 'WORKFLOW_EVIDENCE_NOT_FOUND',
          messageKey: 'workflow.error.evidenceNotFound',
          traceId: 't',
        ));
  }

  @override
  Future<RunEvidenceText> diff(String id, int? item) async {
    await _read();
    return evidence['diff $item'] ?? const RunEvidenceText(text: 'diff');
  }
}

/// A model of the product, with a spec, a list of batches and a text.
WorkflowTemplate aTemplate({
  String id = 'batches',
  bool available = true,
  bool budgetRequired = true,
}) => WorkflowTemplate(
  id: id,
  titleKey: 'workflow.template.${id}Title',
  descriptionKey: 'workflow.template.${id}Description',
  available: available,
  budgetRequired: budgetRequired,
  inputs: const <TemplateInput>[
    TemplateInput(
      name: 'spec',
      type: TemplateInputType.path,
      labelKey: 'workflow.template.inputSpec',
      required: true,
    ),
    TemplateInput(
      name: 'batches',
      type: TemplateInputType.list,
      labelKey: 'workflow.template.inputBatches',
      required: true,
    ),
    TemplateInput(
      name: 'verify',
      type: TemplateInputType.text,
      labelKey: 'workflow.template.inputVerify',
      defaultValue: 'npm test',
    ),
  ],
);

/// A batch of a run, of the loop entry 1.
RunItem aBatch(
  int index, {
  ItemStatus status = ItemStatus.pending,
  RunHandoff? handoff,
  RunVerification? verification,
  RunCommit? commit,
  int attempts = 0,
  DateTime? startedAt,
}) => RunItem(
  loop: 'each',
  loopSeq: 1,
  index: index,
  status: status,
  label: 'batch ${index + 1}',
  attempts: attempts,
  startedAt: startedAt,
  handoff: handoff,
  verification: verification,
  commit: commit,
);

/// The `409` of a remediation another screen applied first (S-216).
const Failure remediationStale = ServerFailure(
  code: 'WORKFLOW_REMEDIATION_STALE',
  messageKey: 'workflow.error.remediationStale',
  traceId: 't',
);
