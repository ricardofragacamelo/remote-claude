/// A run by hand on the phone (plan 32, B-42, S-215): the form drawn from the inputs of the active
/// version, one field under the other so it fits a phone and scrolls over the keyboard; the fields
/// the server refused say why, on themselves. Started, the run opens; held by the global switch, the
/// screen says so.
library;

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/core/navigation/routes.dart';
import 'package:remote_claude/core/theme/app_theme.dart';
import 'package:remote_claude/core/widgets/failure_line.dart';
import 'package:remote_claude/core/widgets/loaded_view.dart';
import 'package:remote_claude/core/widgets/note_line.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_item.dart';
import 'package:remote_claude/features/workflow/presentation/providers/manual_run_controller.dart';
import 'package:remote_claude/features/workflow/presentation/widgets/workflow_screen.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// The screen of a run by hand of [workflowId].
class ManualRunPage extends ConsumerWidget {
  const ManualRunPage({required this.workflowId, super.key});

  final String workflowId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final AsyncValue<RunForm> form = ref.watch(runFormProvider(workflowId));
    final String? name = form.value?.name;

    ref.listen<RunStarting>(manualRunControllerProvider(workflowId), (
      RunStarting? _,
      RunStarting next,
    ) {
      final String? runId = next.started?.runId;
      if (runId != null) {
        context.replace(workflowRunRouteFor(runId));
      }
    });

    return WorkflowScreen<RunForm>(
      title: name == null ? l10n.workflowsRun : l10n.workflowStartTitle(name),
      help: l10n.workflowStartHelpBody,
      value: form,
      labels: LoadedLabels(
        loading: l10n.workflowStartLoading,
        emptyTitle: l10n.workflowStartNoInputs,
        emptyDescription: l10n.workflowStartDescription,
      ),
      onRetry: () => ref.invalidate(runFormProvider(workflowId)),
      builder: (RunForm loaded) => RunFormView(form: loaded),
    );
  }
}

/// The fields of [form], what each holds, and the button that starts the run.
class RunFormView extends ConsumerStatefulWidget {
  const RunFormView({required this.form, super.key});

  final RunForm form;

  @override
  ConsumerState<RunFormView> createState() => _RunFormViewState();
}

class _RunFormViewState extends ConsumerState<RunFormView> {
  /// What each field holds, by input — its default to start with.
  late final Map<String, String> _values = <String, String>{
    for (final RunInput input in widget.form.inputs) input.name: input.defaultValue ?? '',
  };

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final RunStarting starting = ref.watch(manualRunControllerProvider(widget.form.workflowId));
    final Map<String, String> problems = starting.problems;

    return ListView(
      padding: const EdgeInsets.all(Tokens.spaceMd),
      children: <Widget>[
        Text(
          widget.form.inputs.isEmpty ? l10n.workflowStartNoInputs : l10n.workflowStartDescription,
        ),
        for (final RunInput input in widget.form.inputs)
          Padding(
            padding: const EdgeInsets.only(top: Tokens.spaceMd),
            child: RunInputField(
              input: input,
              value: _values[input.name] ?? '',
              problem: problems[input.name],
              onChanged: (String value) => setState(() => _values[input.name] = value),
            ),
          ),
        RunFormFooter(
          starting: starting,
          fieldsRefused: problems.isNotEmpty,
          label: l10n.workflowStartConfirm,
          onStart: starting.sending ? null : _start,
        ),
      ],
    );
  }

  void _start() => unawaited(
    ref
        .read(manualRunControllerProvider(widget.form.workflowId).notifier)
        .start(widget.form.inputs, Map<String, String>.of(_values)),
  );
}

/// The word of a field the server refused, by the rule it broke.
/// The end of a form that starts a run: why it was refused — when no field says it —, that it was
/// held by the global switch, and the button, held while the request is on its way.
class RunFormFooter extends StatelessWidget {
  const RunFormFooter({
    required this.starting,
    required this.fieldsRefused,
    required this.label,
    required this.onStart,
    super.key,
  });

  final RunStarting starting;

  /// Whether a field already says why the backend refused it.
  final bool fieldsRefused;
  final String label;
  final VoidCallback? onStart;

  @override
  Widget build(BuildContext context) {
    final Failure? failure = starting.failure;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        if (failure != null && !fieldsRefused) FailureLine(failure: failure),
        if (starting.started?.held ?? false)
          NoteLine(AppLocalizations.of(context).workflowStartHeld),
        Padding(
          padding: const EdgeInsets.only(top: Tokens.spaceLg),
          child: FilledButton.icon(
            style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(56)),
            icon: const Icon(Icons.play_arrow),
            label: Text(label),
            onPressed: onStart,
          ),
        ),
      ],
    );
  }
}

String ruleText(AppLocalizations l10n, String rule) => switch (rule) {
  'required' => l10n.workflowRuleRequired,
  'unknown' => l10n.workflowRuleUnknown,
  _ => l10n.workflowRuleType,
};

/// One input as a field of the kind its type asks for: a choice for yes-or-no and an enumeration,
/// several lines for a list, digits for a number, and text — a folder's path too — for the rest.
class RunInputField extends StatelessWidget {
  const RunInputField({
    required this.input,
    required this.value,
    required this.onChanged,
    super.key,
    this.problem,
  });

  final RunInput input;
  final String value;
  final String? problem;
  final ValueChanged<String> onChanged;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final String? example = input.example;
    final String? rule = problem;
    final InputDecoration decoration = InputDecoration(
      labelText: input.mandatory ? l10n.workflowStartRequired(input.label) : input.label,
      helperText: example == null ? null : l10n.workflowStartExample(example),
      helperMaxLines: 3,
      errorText: rule == null ? null : ruleText(l10n, rule),
      hintText: _hint(l10n),
      border: const OutlineInputBorder(),
    );

    return switch (input.type) {
      RunInputType.boolean || RunInputType.choice => _choice(l10n, decoration),
      _ => TextFormField(
        initialValue: value,
        decoration: decoration,
        keyboardType: _keyboard(),
        minLines: input.type == RunInputType.list ? 3 : 1,
        maxLines: input.type == RunInputType.list ? null : 1,
        onChanged: onChanged,
      ),
    };
  }

  Widget _choice(AppLocalizations l10n, InputDecoration decoration) {
    final bool yesNo = input.type == RunInputType.boolean;
    final List<String> options = yesNo ? const <String>['true', 'false'] : input.options;
    String label(String option) =>
        !yesNo ? option : (option == 'true' ? l10n.workflowStartYes : l10n.workflowStartNo);

    return DropdownButtonFormField<String>(
      initialValue: options.contains(value) ? value : '',
      isExpanded: true,
      decoration: decoration,
      items: <DropdownMenuItem<String>>[
        DropdownMenuItem<String>(value: '', child: Text(l10n.workflowStartChoose)),
        for (final String option in options)
          DropdownMenuItem<String>(value: option, child: Text(label(option))),
      ],
      onChanged: (String? chosen) => onChanged(chosen ?? ''),
    );
  }

  String? _hint(AppLocalizations l10n) => switch (input.type) {
    RunInputType.path => l10n.workflowStartPathHint,
    RunInputType.list => l10n.workflowStartListHint,
    _ => null,
  };

  TextInputType _keyboard() => switch (input.type) {
    RunInputType.number => const TextInputType.numberWithOptions(decimal: true, signed: true),
    RunInputType.list => TextInputType.multiline,
    _ => TextInputType.text,
  };
}
