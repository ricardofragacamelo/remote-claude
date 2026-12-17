/// The runs of the workflows, as the app draws them (plan 32, B-40, B-42).
///
/// Named apart from the contract's `WorkflowRun` and `WorkflowRunSummary`: the wire stops at the
/// mapper. Pure Dart.
library;

import 'package:equatable/equatable.dart';
import 'package:remote_claude/features/workflow/domain/entities/run_batch.dart';

/// Where a run is; one this build does not know is [unknown] — shown, never acted on.
enum RunStatus {
  queued,
  running,
  waiting,
  paused,
  succeeded,
  failed,
  stopped,
  interrupted,
  unknown,
}

/// The status [name] stands for — [RunStatus.unknown] for one this build does not know.
RunStatus runStatusNamed(String name) => RunStatus.values.firstWhere(
  (RunStatus each) => each.name == name,
  orElse: () => RunStatus.unknown,
);

/// The states a run is still in the engine's hands in — the top of the list (S-213).
const Set<RunStatus> activeStatuses = <RunStatus>{
  RunStatus.queued,
  RunStatus.running,
  RunStatus.waiting,
  RunStatus.paused,
  RunStatus.interrupted,
};

/// Where a step is.
enum StepStatus { pending, running, waiting, succeeded, failed, skipped, cancelled, unknown }

/// The controls of a run (B-29), with the word of the route.
enum RunControl {
  pause('pause'),
  resume('resume'),
  stop('stop'),
  abort('abort'),

  /// `continue` — a word Dart keeps for itself.
  proceed('continue');

  const RunControl(this.wire);

  /// The last segment of `POST /workflow-runs/:id/:control`.
  final String wire;

  /// Whether it ends the run, and so is asked first (S-214).
  bool get destructive => this == RunControl.stop || this == RunControl.abort;
}

/// What a run spent, against its budget, as decimal strings and their unit.
class RunCost extends Equatable {
  const RunCost({required this.amount, required this.unit, this.budget});

  final String amount;
  final String unit;
  final String? budget;

  @override
  List<Object?> get props => <Object?>[amount, unit, budget];
}

/// A run as the lists show it, and as `workflow.runUpdated` says it changed.
class RunSummary extends Equatable {
  const RunSummary({
    required this.id,
    required this.workflowName,
    required this.status,
    required this.cost,
    this.workflowId,
    this.startedAt,
    this.durationMs,
    this.holdKind,
    this.imported = false,
  });

  final String id;
  final String? workflowId;
  final String workflowName;
  final RunStatus status;
  final RunCost cost;
  final DateTime? startedAt;
  final int? durationMs;

  /// What holds it where it is — `pause` while a pause was asked and the step still runs.
  final String? holdKind;

  /// It came in a package from another installation: history, read-only (plan 33, B-26).
  final bool imported;

  bool get isActive => activeStatuses.contains(status);

  @override
  List<Object?> get props => <Object?>[
    id,
    workflowId,
    workflowName,
    status,
    cost,
    startedAt,
    durationMs,
    holdKind,
    imported,
  ];
}

/// Where an imported run came from: the file, and when it came in (plan 33, B-26).
class ImportOrigin extends Equatable {
  const ImportOrigin({required this.importedAt, this.fileName});

  final DateTime importedAt;
  final String? fileName;

  @override
  List<Object?> get props => <Object?>[importedAt, fileName];
}

/// When the retention of `runs.keep` removes a run — said only when it is soon (plan 33, D-09).
class RunRetention extends Equatable {
  const RunRetention({this.leavesAt, this.withNextRun = false});

  /// When it leaves by days.
  final DateTime? leavesAt;

  /// It leaves with the next run of its workflow.
  final bool withNextRun;

  @override
  List<Object?> get props => <Object?>[leavesAt, withNextRun];
}

/// The session of a step of an imported run: its title, and whether its conversation is here.
class RunSession extends Equatable {
  const RunSession({this.title, this.available});

  final String? title;

  /// Whether this installation has its conversation — `null` for a run that ran here (B-17).
  final bool? available;

  @override
  List<Object?> get props => <Object?>[title, available];
}

/// An error of a step, and the ways out it offers.
class RunError extends Equatable {
  const RunError({
    required this.kind,
    this.params = const <String, String>{},
    this.details,
    this.remediations = const <String>[],
    this.open = false,
    this.log,
    this.cause,
    this.guidance,
  });

  /// What went wrong — the word the screen says it by.
  final String kind;
  final Map<String, String> params;

  /// What the backend could say more, already in words of the run (an exit, a validation).
  final String? details;

  /// The remediations it offers, by name.
  final List<String> remediations;

  /// Whether it still waits for one of them.
  final bool open;

  /// The name of the log that explains it (plan 34).
  final String? log;

  /// What the diagnosis found, and the guidance it wrote for another attempt (plan 34, B-15).
  final String? cause;
  final String? guidance;

  @override
  List<Object?> get props => <Object?>[
    kind,
    params,
    details,
    remediations,
    open,
    log,
    cause,
    guidance,
  ];
}

/// One entry of the timeline.
class RunStep extends Equatable {
  const RunStep({
    required this.seq,
    required this.step,
    required this.status,
    this.prompt,
    this.output,
    this.error,
    this.session,
    this.itemIndex,
    this.cost,
    this.sessionId,
    this.answeredBy,
    this.handedOver,
  });

  final int seq;

  /// The name of the step in the workflow.
  final String step;
  final StepStatus status;

  /// What the step asked the agent, when it asked.
  final String? prompt;

  /// What it answered, as indented text.
  final String? output;
  final RunError? error;

  /// The session it ran in, when it ran in one.
  final RunSession? session;

  /// The batch it ran for, inside a loop (plan 34).
  final int? itemIndex;

  /// What its sessions cost, as a decimal string.
  final String? cost;

  /// The id of its session — what "take over" opens the chat of (plan 34, B-35).
  final String? sessionId;

  /// Who answered the request of an answer step — `fixed`, `responder` or `person` (plan 35, B-24).
  final String? answeredBy;

  /// Why the request of an answer step went back to the person, when it did.
  final String? handedOver;

  RunStep withError(RunError raised) => RunStep(
    seq: seq,
    step: step,
    status: status,
    prompt: prompt,
    output: output,
    error: raised,
    session: session,
    itemIndex: itemIndex,
    cost: cost,
    sessionId: sessionId,
    answeredBy: answeredBy,
    handedOver: handedOver,
  );

  @override
  List<Object?> get props => <Object?>[
    seq,
    step,
    status,
    prompt,
    output,
    error,
    session,
    itemIndex,
    cost,
    sessionId,
    answeredBy,
    handedOver,
  ];
}

/// A decision the run opened.
class RunDecision extends Equatable {
  const RunDecision({
    required this.id,
    required this.title,
    required this.answered,
    this.from,
    this.seq,
    this.titleKey,
    this.titleParams = const <String, String>{},
  });

  final String id;
  final String title;
  final bool answered;

  /// `web` or `mobile`, once answered.
  final String? from;

  /// The entry that opened it.
  final int? seq;

  /// The key of the title, when the engine opened it (plan 34, D-41), and its parameters.
  final String? titleKey;
  final Map<String, String> titleParams;

  @override
  List<Object?> get props => <Object?>[id, title, answered, from, seq, titleKey, titleParams];
}

/// A control or a remediation applied to the run.
class RunRemediation extends Equatable {
  const RunRemediation({required this.at, required this.action, this.errorSeq, this.from});

  final String at;
  final String action;

  /// The entry whose error it answered, when it answered one.
  final int? errorSeq;

  /// `web` or `mobile`.
  final String? from;

  @override
  List<Object?> get props => <Object?>[at, action, errorSeq, from];
}

/// One run, whole: its head, its timeline, its decisions and what was applied to it.
class WorkflowRun extends Equatable {
  const WorkflowRun({
    required this.summary,
    this.steps = const <RunStep>[],
    this.decisions = const <RunDecision>[],
    this.remediations = const <RunRemediation>[],
    this.importOrigin,
    this.retention,
    this.items = const <RunItem>[],
  });

  final RunSummary summary;
  final List<RunStep> steps;
  final List<RunDecision> decisions;
  final List<RunRemediation> remediations;

  /// Where an imported run came from (plan 33).
  final ImportOrigin? importOrigin;

  /// When the retention removes it, if soon (plan 33).
  final RunRetention? retention;

  /// Its batches, in order of their loop and index (plan 34).
  final List<RunItem> items;

  String get id => summary.id;

  /// The batches the panel shows — of each loop, its latest entry.
  List<RunItem> get batches => latestBatches(items);

  /// How many of them are done, of all (S-202).
  RunProgress get progress {
    final List<RunItem> shown = batches;
    return RunProgress(
      done: shown.where((RunItem item) => item.status == ItemStatus.done).length,
      total: shown.length,
    );
  }

  /// The entries of the timeline [item] ran — of its own loop entry only.
  List<RunStep> stepsOf(RunItem item) {
    final int next = steps
        .where((RunStep step) => step.step == item.loop && step.seq > item.loopSeq)
        .fold(1 << 30, (int lowest, RunStep step) => step.seq < lowest ? step.seq : lowest);
    return <RunStep>[
      for (final RunStep step in steps)
        if (step.itemIndex == item.index && step.seq > item.loopSeq && step.seq < next) step,
    ];
  }

  /// How many decisions of it wait.
  int get waiting => decisions.where((RunDecision decision) => !decision.answered).length;

  /// The steps that carry an error, in order.
  List<RunStep> get failed => <RunStep>[
    for (final RunStep step in steps)
      if (step.error != null) step,
  ];

  /// Whether it failed here — or stopped with an error —, so there is something to fix on the web
  /// (plan 41, B-14): never one that came from another installation, nor one still going.
  bool get hasFailureToFix =>
      !summary.imported &&
      switch (summary.status) {
        RunStatus.failed => true,
        RunStatus.stopped || RunStatus.interrupted => failed.isNotEmpty,
        _ => false,
      };

  /// The last thing applied to the error of [seq], or `null`.
  RunRemediation? appliedTo(int seq) =>
      remediations.lastWhereOrNull((RunRemediation entry) => entry.errorSeq == seq);

  WorkflowRun _with({
    RunSummary? summary,
    List<RunStep>? steps,
    List<RunRemediation>? remediations,
    List<RunItem>? items,
  }) => WorkflowRun(
    summary: summary ?? this.summary,
    steps: steps ?? this.steps,
    decisions: decisions,
    remediations: remediations ?? this.remediations,
    importOrigin: importOrigin,
    retention: retention,
    items: items ?? this.items,
  );

  /// A batch as `workflow.itemUpdated` says it now (S-202).
  WorkflowRun withItemOf(RunItem item) => _with(items: withItem(items, item));

  /// The head as `workflow.runUpdated` says it now.
  WorkflowRun withSummary(RunSummary next) => _with(summary: next);

  /// [step] in its place — the same `seq` replaced, a new one added in order (S-208).
  WorkflowRun withStep(RunStep step) => _with(
    steps: <RunStep>[
      for (final RunStep entry in steps)
        if (entry.seq != step.seq) entry,
      step,
    ]..sort((RunStep a, RunStep b) => a.seq.compareTo(b.seq)),
  );

  /// The error raised on the entry [seq] — nothing, for an entry this screen does not have yet.
  WorkflowRun withError(int seq, RunError error) => _with(
    steps: <RunStep>[
      for (final RunStep entry in steps) entry.seq == seq ? entry.withError(error) : entry,
    ],
  );

  /// A control or a remediation applied — on another screen too, once (S-216).
  WorkflowRun withRemediation(RunRemediation remediation) => remediations.contains(remediation)
      ? this
      : _with(remediations: <RunRemediation>[...remediations, remediation]);

  @override
  List<Object?> get props => <Object?>[
    summary,
    steps,
    decisions,
    remediations,
    importOrigin,
    retention,
    items,
  ];
}

extension<T> on List<T> {
  T? lastWhereOrNull(bool Function(T element) test) {
    for (int index = length - 1; index >= 0; index -= 1) {
      if (test(this[index])) {
        return this[index];
      }
    }
    return null;
  }
}

/// The controls of each state; a run going with a pause asked holds the resume instead (S-214).
const Map<RunStatus, List<RunControl>> _controls = <RunStatus, List<RunControl>>{
  RunStatus.running: <RunControl>[RunControl.pause, RunControl.stop, RunControl.abort],
  RunStatus.waiting: <RunControl>[RunControl.pause, RunControl.stop, RunControl.abort],
  RunStatus.paused: <RunControl>[RunControl.resume, RunControl.stop, RunControl.abort],
  RunStatus.queued: <RunControl>[RunControl.stop],
  RunStatus.failed: <RunControl>[RunControl.stop],
  RunStatus.interrupted: <RunControl>[RunControl.stop],
  RunStatus.stopped: <RunControl>[RunControl.proceed],
};

/// Which controls [run] offers in its state: pause only going, resume only paused (S-214).
List<RunControl> controlsOf(RunSummary run) {
  // An imported run is history: no control reaches it (plan 33, D-23).
  if (run.imported) {
    return const <RunControl>[];
  }
  final List<RunControl> controls = _controls[run.status] ?? const <RunControl>[];
  return run.holdKind == 'pause'
      ? <RunControl>[
          for (final RunControl control in controls)
            control == RunControl.pause ? RunControl.resume : control,
        ]
      : controls;
}

/// [runs], the active ones first, then the newest (S-213).
List<RunSummary> activeFirst(List<RunSummary> runs) {
  int rank(RunSummary run) => run.isActive ? 0 : 1;
  final DateTime never = DateTime.utc(0);
  return <RunSummary>[...runs]..sort(
    (RunSummary a, RunSummary b) => rank(a) != rank(b)
        ? rank(a) - rank(b)
        : (b.startedAt ?? never).compareTo(a.startedAt ?? never),
  );
}
