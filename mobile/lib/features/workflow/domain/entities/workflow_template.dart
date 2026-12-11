/// The models of the product and what a run of one is started with (plan 34, B-34).
library;

import 'package:equatable/equatable.dart';

/// The kinds of input a model asks for.
enum TemplateInputType { path, text, list }

/// One input of a model's form: its name, its kind, the key of its label, its default.
class TemplateInput extends Equatable {
  const TemplateInput({
    required this.name,
    required this.type,
    required this.labelKey,
    this.required = false,
    this.defaultValue,
  });

  final String name;
  final TemplateInputType type;

  /// A key of the web's catalogue (`workflow.template.*`) — the app says it in its own words.
  final String labelKey;
  final bool required;
  final String? defaultValue;

  @override
  List<Object?> get props => <Object?>[name, type, labelKey, required, defaultValue];
}

/// A model of the product.
class WorkflowTemplate extends Equatable {
  const WorkflowTemplate({
    required this.id,
    required this.titleKey,
    required this.descriptionKey,
    this.inputs = const <TemplateInput>[],
    this.available = true,
    this.budgetRequired = false,
  });

  final String id;
  final String titleKey;
  final String descriptionKey;
  final List<TemplateInput> inputs;

  /// `false` when the engine of this installation cannot run it.
  final bool available;

  /// The engine reports cost: the form asks for a budget.
  final bool budgetRequired;

  @override
  List<Object?> get props => <Object?>[
    id,
    titleKey,
    descriptionKey,
    inputs,
    available,
    budgetRequired,
  ];
}

/// The autonomy profiles a run of a model may take (plan 34, B-22).
enum AutonomyProfile { supervised, balanced, autonomous }

/// The commit policies a run of a model may take (plan 34, B-20).
enum CommitPolicy { perItem, atEnd, never }

/// What a run of a model is started with: the folder, the inputs and the fields of the form.
class TemplateRequest extends Equatable {
  const TemplateRequest({
    required this.workspace,
    this.inputs = const <String, Object>{},
    this.autonomy = AutonomyProfile.balanced,
    this.commit = CommitPolicy.perItem,
    this.budgetUsd,
    this.timeout,
  });

  final String workspace;

  /// A text, or — a list — its items; an empty one is left out, for its default.
  final Map<String, Object> inputs;
  final AutonomyProfile autonomy;
  final CommitPolicy commit;
  final double? budgetUsd;
  final String? timeout;

  @override
  List<Object?> get props => <Object?>[workspace, inputs, autonomy, commit, budgetUsd, timeout];
}

/// A log or a diff of a run, as text, and whether it was cut (plan 34, B-35).
class RunEvidenceText extends Equatable {
  const RunEvidenceText({required this.text, this.truncated = false});

  final String text;
  final bool truncated;

  @override
  List<Object?> get props => <Object?>[text, truncated];
}
