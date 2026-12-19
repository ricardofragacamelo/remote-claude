/// The workflows of the person, as the app draws them (plan 32, B-40).
///
/// Named apart from the contract's `WorkflowSummary` and `WorkflowDetailPayload`: the wire stops at
/// the mapper, and the screens read these. Pure Dart.
library;

import 'package:equatable/equatable.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_schedule.dart';

/// What a workflow is now — the word of its row (S-210).
enum WorkflowState {
  /// A version is active, and it is the latest.
  active,

  /// A version is active, and a newer valid one waits for review — on the web (D-34).
  pending,

  /// Nothing is active.
  inactive,

  /// Nothing is active, and the latest version has errors.
  invalid,
}

/// The last run of a workflow, as its row names it.
class WorkflowLastRun extends Equatable {
  const WorkflowLastRun({required this.id, required this.status});

  final String id;

  /// The run's status, as the wire says it — read by the run's words.
  final String status;

  @override
  List<Object?> get props => <Object?>[id, status];
}

/// One workflow of the list.
class WorkflowItem extends Equatable {
  const WorkflowItem({
    required this.id,
    required this.name,
    required this.latestVersion,
    required this.valid,
    this.activeVersion,
    this.lastRun,
    this.conflictsWith = const <String>[],
    this.schedule,
  });

  final String id;
  final String name;
  final int latestVersion;

  /// The version that runs, or `null` when none does.
  final int? activeVersion;

  /// Whether the latest version is valid.
  final bool valid;
  final WorkflowLastRun? lastRun;

  /// The names of the workflows that wanted the same request as this one, last time — none answered
  /// it, the person did (plan 35, D-11).
  final List<String> conflictsWith;

  /// When its active version fires, for a schedule trigger — `null` for any other (plan 37, B-17).
  final WorkflowSchedule? schedule;

  /// What it is now — the same reading as the web's (S-188, S-210).
  WorkflowState get state {
    final int? active = activeVersion;
    if (active == null) {
      return valid ? WorkflowState.inactive : WorkflowState.invalid;
    }
    return latestVersion > active && valid ? WorkflowState.pending : WorkflowState.active;
  }

  @override
  List<Object?> get props => <Object?>[
    id,
    name,
    latestVersion,
    activeVersion,
    valid,
    lastRun,
    conflictsWith,
    schedule,
  ];
}

/// The list, and where the global switch stands.
class WorkflowList extends Equatable {
  const WorkflowList({required this.items, required this.paused, required this.held});

  final List<WorkflowItem> items;

  /// Whether every workflow is paused (S-212).
  final bool paused;

  /// How many runs wait for the switch to be turned back on.
  final int held;

  WorkflowList copyWith({bool? paused, int? held}) =>
      WorkflowList(items: items, paused: paused ?? this.paused, held: held ?? this.held);

  @override
  List<Object?> get props => <Object?>[items, paused, held];
}

/// A version that is — or was — turned on, and the text it was turned on with.
class WorkflowActivation extends Equatable {
  const WorkflowActivation({required this.version, required this.contentHash});

  final int version;

  /// What the activation is sent with: the server refuses a text that changed since (D-34).
  final String contentHash;

  @override
  List<Object?> get props => <Object?>[version, contentHash];
}

/// One workflow, with what the app may turn on (D-34).
class WorkflowDetail extends Equatable {
  const WorkflowDetail({
    required this.id,
    required this.name,
    required this.latestVersion,
    required this.latestValid,
    this.active,
    this.lastActivation,
    this.schedule,
  });

  final String id;
  final String name;
  final int latestVersion;
  final bool latestValid;

  /// When its active version fires, for a schedule trigger — `null` for any other (plan 37, B-17).
  final WorkflowSchedule? schedule;

  /// The version that runs now, or `null`.
  final WorkflowActivation? active;

  /// The version that ran last — the active one, while there is one; `null` for one never turned on.
  final WorkflowActivation? lastActivation;

  /// What the phone may turn on again: only a version somebody already reviewed and turned on,
  /// and only while nothing runs (D-34, S-211). Never a version that was never active.
  WorkflowActivation? get reactivatable => active == null ? lastActivation : null;

  /// Whether a version newer than the one that ran waits for a review — which is the web's.
  bool get reviewWaits {
    final int? reviewed = (active ?? lastActivation)?.version;
    return reviewed == null || latestVersion > reviewed;
  }

  @override
  List<Object?> get props => <Object?>[
    id,
    name,
    latestVersion,
    latestValid,
    active,
    lastActivation,
    schedule,
  ];
}

/// The kinds of input a run by hand asks for; one this build does not know is [unknown], typed as text.
enum RunInputType { text, number, boolean, choice, path, list, unknown }

/// One input of the active version (S-215).
class RunInput extends Equatable {
  const RunInput({
    required this.name,
    required this.type,
    required this.label,
    this.defaultValue,
    this.options = const <String>[],
    this.mandatory = false,
    this.example,
  });

  final String name;
  final RunInputType type;
  final String label;
  final String? defaultValue;

  /// The choices of a [RunInputType.choice].
  final List<String> options;
  final bool mandatory;
  final String? example;

  @override
  List<Object?> get props => <Object?>[
    name,
    type,
    label,
    defaultValue,
    options,
    mandatory,
    example,
  ];
}

/// What a run by hand asks for: the workflow, its active version and its inputs.
class RunForm extends Equatable {
  const RunForm({required this.workflowId, required this.name, required this.inputs});

  final String workflowId;
  final String name;
  final List<RunInput> inputs;

  @override
  List<Object?> get props => <Object?>[workflowId, name, inputs];
}

/// How a run by hand was taken: started — with its id — or held while the switch is off.
class RunStart extends Equatable {
  const RunStart({required this.held, this.runId});

  final String? runId;
  final bool held;

  @override
  List<Object?> get props => <Object?>[runId, held];
}
