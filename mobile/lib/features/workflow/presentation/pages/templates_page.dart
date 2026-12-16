/// "Run a model" on the phone (plan 34, B-34): the models of the product and the form of one, in
/// a column that fits a screen of 360 dp.
library;

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:remote_claude/core/navigation/routes.dart';
import 'package:remote_claude/core/theme/app_theme.dart';
import 'package:remote_claude/core/widgets/owned_text.dart';
import 'package:remote_claude/core/widgets/loaded_view.dart';
import 'package:remote_claude/features/files/files.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_template.dart';
import 'package:remote_claude/features/workflow/presentation/pages/manual_run_page.dart';
import 'package:remote_claude/features/workflow/presentation/providers/manual_run_controller.dart';
import 'package:remote_claude/features/workflow/presentation/providers/template_run_controller.dart';
import 'package:remote_claude/features/workflow/presentation/widgets/workflow_screen.dart';
import 'package:remote_claude/features/workflow/presentation/workflow_words.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// The models, each with what it does — one the engine cannot run says so —, and the form of the
/// one chosen.
class TemplatesPage extends ConsumerStatefulWidget {
  const TemplatesPage({required this.folderChoices, this.refreshFolders, super.key});

  /// The folders a run may work in, by path — what the app knows of the person's folders, handed
  /// in where the app is composed: this feature never reaches the workspace's.
  final FolderChoices folderChoices;

  /// Reads the person's folders again as the screen opens: a folder opened on another screen since
  /// the app last read them is offered too (plan 34, D-94).
  final FolderRefresh? refreshFolders;

  @override
  ConsumerState<TemplatesPage> createState() => _TemplatesPageState();
}

class _TemplatesPageState extends ConsumerState<TemplatesPage> {
  String? _chosen;

  @override
  void initState() {
    super.initState();
    final FolderRefresh? refresh = widget.refreshFolders;
    if (refresh != null) {
      unawaited(refresh(ref));
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    return WorkflowScreen<List<WorkflowTemplate>>(
      title: l10n.workflowTemplatesTitle,
      help: l10n.workflowTemplatesHelpBody,
      value: ref.watch(workflowTemplatesProvider),
      labels: LoadedLabels(
        loading: l10n.workflowTemplatesLoading,
        emptyTitle: l10n.workflowTemplatesEmpty,
        emptyDescription: l10n.workflowTemplatesEmpty,
      ),
      isEmpty: (List<WorkflowTemplate> templates) => templates.isEmpty,
      onRetry: () => ref.invalidate(workflowTemplatesProvider),
      builder: (List<WorkflowTemplate> templates) {
        final WorkflowTemplate? template = templates
            .where((WorkflowTemplate each) => each.id == _chosen)
            .firstOrNull;
        return template == null
            ? _Choices(templates: templates, onChoose: (String id) => setState(() => _chosen = id))
            : TemplateForm(
                key: ValueKey<String>(template.id),
                template: template,
                folderChoices: widget.folderChoices,
                onBack: () => setState(() => _chosen = null),
              );
      },
    );
  }
}

class _Choices extends StatelessWidget {
  const _Choices({required this.templates, required this.onChoose});

  final List<WorkflowTemplate> templates;
  final ValueChanged<String> onChoose;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    return ListView(
      padding: const EdgeInsets.all(Tokens.spaceMd),
      children: <Widget>[
        for (final WorkflowTemplate template in templates)
          Card(
            child: ListTile(
              minTileHeight: 72,
              title: Text(templateText(l10n, template.titleKey)),
              subtitle: Text(
                template.available
                    ? templateText(l10n, template.descriptionKey)
                    : l10n.workflowTemplatesUnavailable,
              ),
              onTap: () => onChoose(template.id),
            ),
          ),
      ],
    );
  }
}

/// The form of a model: the folder, its inputs — the spec a file of that folder, the batches a
/// list —, the autonomy with what it means, the budget only when the engine reports cost, the time
/// and git. A field the backend refused is marked; "Run" is held while the request is on its way,
/// and the same form sent again starts one run (S-199…S-201).
class TemplateForm extends ConsumerStatefulWidget {
  const TemplateForm({
    required this.template,
    required this.folderChoices,
    required this.onBack,
    super.key,
  });

  final WorkflowTemplate template;
  final FolderChoices folderChoices;
  final VoidCallback onBack;

  @override
  ConsumerState<TemplateForm> createState() => _TemplateFormState();
}

class _TemplateFormState extends ConsumerState<TemplateForm> {
  String? _folder;
  late final Map<String, String> _texts = <String, String>{
    for (final TemplateInput input in widget.template.inputs)
      if (input.type != TemplateInputType.list) input.name: input.defaultValue ?? '',
  };
  late final Map<String, List<String>> _lists = <String, List<String>>{
    for (final TemplateInput input in widget.template.inputs)
      if (input.type == TemplateInputType.list) input.name: <String>[],
  };
  AutonomyProfile _autonomy = AutonomyProfile.balanced;
  CommitPolicy _commit = CommitPolicy.perItem;
  String _budget = '';
  String _timeout = '';

  TemplateRunController get _run =>
      ref.read(templateRunControllerProvider(widget.template.id).notifier);

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final RunStarting starting = ref.watch(templateRunControllerProvider(widget.template.id));
    ref.listen<RunStarting>(templateRunControllerProvider(widget.template.id), (
      RunStarting? _,
      RunStarting next,
    ) {
      if (next.started?.runId case final String runId) {
        context.replace(workflowRunRouteFor(runId));
      }
    });
    // An input is refused by `inputs.<name>`; the form knows it by its name.
    final Map<String, String> problems = <String, String>{
      for (final MapEntry<String, String> entry in starting.problems.entries)
        entry.key.replaceFirst('inputs.', ''): entry.value,
    };
    return ListView(
      padding: const EdgeInsets.all(Tokens.spaceMd),
      children: <Widget>[
        Align(
          alignment: AlignmentDirectional.centerStart,
          child: TextButton.icon(
            icon: const Icon(Icons.arrow_back),
            label: Text(l10n.workflowTemplatesBack),
            onPressed: widget.onBack,
          ),
        ),
        Text(
          templateText(l10n, widget.template.titleKey),
          style: Theme.of(context).textTheme.titleLarge,
        ),
        const SizedBox(height: Tokens.spaceMd),
        _FolderField(
          choices: widget.folderChoices,
          value: _folder,
          problem: problems['workspace'],
          onChanged: (String? folder) => setState(() => _folder = folder),
        ),
        for (final TemplateInput input in widget.template.inputs)
          Padding(
            padding: const EdgeInsets.only(top: Tokens.spaceMd),
            child: _input(l10n, input, problems[input.name]),
          ),
        const SizedBox(height: Tokens.spaceMd),
        _Autonomy(
          value: _autonomy,
          onChanged: (AutonomyProfile p) => setState(() => _autonomy = p),
        ),
        if (widget.template.budgetRequired)
          Padding(
            padding: const EdgeInsets.only(top: Tokens.spaceMd),
            child: TextFormField(
              key: const ValueKey<String>('template-budget'),
              keyboardType: const TextInputType.numberWithOptions(decimal: true),
              decoration: InputDecoration(
                labelText: l10n.workflowRunFormBudget,
                hintText: l10n.workflowRunFormBudgetHint,
                errorText: _ruleOf(l10n, problems['budgetUsd']),
                border: const OutlineInputBorder(),
              ),
              onChanged: (String value) => _budget = value,
            ),
          ),
        Padding(
          padding: const EdgeInsets.only(top: Tokens.spaceMd),
          child: TextFormField(
            key: const ValueKey<String>('template-timeout'),
            decoration: InputDecoration(
              labelText: l10n.workflowRunFormTimeout,
              hintText: l10n.workflowRunFormTimeoutHint,
              errorText: _ruleOf(l10n, problems['timeout']),
              border: const OutlineInputBorder(),
            ),
            onChanged: (String value) => _timeout = value,
          ),
        ),
        Padding(
          padding: const EdgeInsets.only(top: Tokens.spaceMd),
          child: DropdownButtonFormField<CommitPolicy>(
            initialValue: _commit,
            isExpanded: true,
            decoration: InputDecoration(
              labelText: l10n.workflowRunFormCommit,
              border: const OutlineInputBorder(),
            ),
            items: <DropdownMenuItem<CommitPolicy>>[
              for (final CommitPolicy policy in CommitPolicy.values)
                DropdownMenuItem<CommitPolicy>(
                  value: policy,
                  child: Text(commitText(l10n, policy)),
                ),
            ],
            onChanged: (CommitPolicy? policy) => setState(() => _commit = policy ?? _commit),
          ),
        ),
        RunFormFooter(
          starting: starting,
          fieldsRefused: problems.isNotEmpty,
          label: starting.sending ? l10n.workflowRunFormStarting : l10n.workflowRunFormRun,
          onStart: starting.sending || !widget.template.available ? null : _start,
        ),
      ],
    );
  }

  Widget _input(AppLocalizations l10n, TemplateInput input, String? problem) {
    final String label = input.required
        ? l10n.workflowStartRequired(templateText(l10n, input.labelKey))
        : templateText(l10n, input.labelKey);
    return switch (input.type) {
      TemplateInputType.list => _ListField(
        label: label,
        items: _lists[input.name] ?? const <String>[],
        problem: _ruleOf(l10n, problem),
        onChanged: (List<String> items) => setState(() => _lists[input.name] = items),
      ),
      TemplateInputType.path => _SpecField(
        label: label,
        folder: _folder,
        value: _texts[input.name] ?? '',
        problem: _ruleOf(l10n, problem),
        onChanged: (String value) => setState(() => _texts[input.name] = value),
      ),
      TemplateInputType.text => TextFormField(
        key: ValueKey<String>('template-input-${input.name}'),
        initialValue: _texts[input.name],
        decoration: InputDecoration(
          labelText: label,
          errorText: _ruleOf(l10n, problem),
          border: const OutlineInputBorder(),
        ),
        onChanged: (String value) => _texts[input.name] = value,
      ),
    };
  }

  String? _ruleOf(AppLocalizations l10n, String? rule) =>
      rule == null ? null : (rule == 'maxItems' ? l10n.workflowRuleMaxItems : ruleText(l10n, rule));

  void _start() {
    // Empty is no limit (plan 32, D-84). What is not an amount goes as zero, which the backend
    // refuses: a mistyped budget never becomes a run without one. A comma is a decimal point.
    final String written = _budget.trim().replaceAll(',', '.');
    final double? budget = written.isEmpty ? null : double.tryParse(written) ?? 0;
    final TemplateRequest request = TemplateRequest(
      workspace: _folder ?? '',
      inputs: <String, Object>{
        for (final MapEntry<String, String> entry in _texts.entries)
          if (entry.value.trim().isNotEmpty) entry.key: entry.value.trim(),
        for (final MapEntry<String, List<String>> entry in _lists.entries)
          if (entry.value.isNotEmpty) entry.key: List<String>.of(entry.value),
      },
      autonomy: _autonomy,
      commit: _commit,
      budgetUsd: widget.template.budgetRequired ? budget : null,
      timeout: _timeout.trim().isEmpty ? null : _timeout.trim(),
    );
    unawaited(_run.start(request));
  }
}

/// The folder the run works in: one of the person's folders.
/// The folders a run may work in, read with [ref] — so they stay live.
typedef FolderChoices = List<String> Function(WidgetRef ref);

/// Reads the folders of [FolderChoices] again, with [ref].
typedef FolderRefresh = Future<void> Function(WidgetRef ref);

class _FolderField extends ConsumerWidget {
  const _FolderField({
    required this.choices,
    required this.value,
    required this.problem,
    required this.onChanged,
  });

  final FolderChoices choices;
  final String? value;
  final String? problem;
  final ValueChanged<String?> onChanged;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final List<String> folders = choices(ref);
    return DropdownButtonFormField<String>(
      initialValue: value,
      isExpanded: true,
      decoration: InputDecoration(
        labelText: l10n.workflowRunFormFolder,
        errorText: problem == null ? null : ruleText(l10n, problem!),
        border: const OutlineInputBorder(),
      ),
      hint: Text(l10n.workflowRunFormNoFolder),
      items: <DropdownMenuItem<String>>[
        for (final String folder in folders)
          DropdownMenuItem<String>(
            value: folder,
            child: Text(folder, overflow: TextOverflow.ellipsis),
          ),
      ],
      onChanged: onChanged,
    );
  }
}

/// The autonomy, with what the chosen profile means.
class _Autonomy extends StatelessWidget {
  const _Autonomy({required this.value, required this.onChanged});

  final AutonomyProfile value;
  final ValueChanged<AutonomyProfile> onChanged;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    return _Stacked(
      children: <Widget>[
        DropdownButtonFormField<AutonomyProfile>(
          initialValue: value,
          isExpanded: true,
          decoration: InputDecoration(
            labelText: l10n.workflowRunFormAutonomy,
            border: const OutlineInputBorder(),
          ),
          items: <DropdownMenuItem<AutonomyProfile>>[
            for (final AutonomyProfile profile in AutonomyProfile.values)
              DropdownMenuItem<AutonomyProfile>(
                value: profile,
                child: Text(autonomyText(l10n, profile).$1),
              ),
          ],
          onChanged: (AutonomyProfile? profile) => onChanged(profile ?? value),
        ),
        Text(autonomyText(l10n, value).$2, style: Theme.of(context).textTheme.bodySmall),
      ],
    );
  }
}

/// The spec: a file of the folder chosen, picked in the file browser of the app (S-200) — or
/// written by hand.
class _SpecField extends StatelessWidget {
  const _SpecField({
    required this.label,
    required this.folder,
    required this.value,
    required this.problem,
    required this.onChanged,
  });

  final String? folder;
  final String label;
  final String? problem;
  final String value;
  final ValueChanged<String> onChanged;

  @override
  Widget build(BuildContext context) {
    final String? root = folder;
    final AppLocalizations l10n = AppLocalizations.of(context);
    return _Stacked(
      children: <Widget>[
        TextFormField(
          key: ValueKey<String>('template-spec-$value'),
          initialValue: value,
          enabled: root != null,
          decoration: InputDecoration(
            labelText: label,
            helperText: root == null ? l10n.workflowRunFormChooseFolderFirst : null,
            errorText: problem,
            border: const OutlineInputBorder(),
          ),
          onChanged: onChanged,
        ),
        OutlinedButton.icon(
          style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(48)),
          icon: const Icon(Icons.folder_open),
          label: Text(l10n.workflowRunFormPickSpec),
          onPressed: root == null ? null : () => unawaited(_pick(context, root)),
        ),
      ],
    );
  }

  Future<void> _pick(BuildContext context, String root) async {
    final String? picked = await Navigator.of(context).push<String>(
      MaterialPageRoute<String>(
        builder: (BuildContext inner) => Scaffold(
          appBar: AppBar(title: Text(AppLocalizations.of(inner).workflowRunFormPickSpec)),
          body: FilesPanel(
            folder: root,
            onOpenFile: (FileEntry file) => Navigator.of(inner).pop(file.path),
          ),
        ),
      ),
    );
    if (picked != null) {
      onChanged(picked);
    }
  }
}

/// A list written item by item: added, moved up or down, and removed.
class _ListField extends StatefulWidget {
  const _ListField({
    required this.label,
    required this.items,
    required this.problem,
    required this.onChanged,
  });

  final String label;
  final List<String> items;
  final String? problem;
  final ValueChanged<List<String>> onChanged;

  @override
  State<_ListField> createState() => _ListFieldState();
}

class _ListFieldState extends State<_ListField> with OwnedText<_ListField> {
  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final Widget heading = Text(widget.label, style: Theme.of(context).textTheme.labelLarge);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        heading,
        EditableItems(items: widget.items, onChanged: widget.onChanged),
        TextField(
          key: const ValueKey<String>('template-list-add'),
          controller: text,
          decoration: InputDecoration(
            hintText: l10n.workflowListAddHint,
            errorText: widget.problem,
            suffixIcon: IconButton(
              tooltip: l10n.workflowListAdd,
              icon: const Icon(Icons.add),
              onPressed: _add,
            ),
          ),
          onSubmitted: (_) => _add(),
        ),
      ],
    );
  }

  void _add() {
    final String item = text.text.trim();
    if (item.isNotEmpty) {
      widget.onChanged(<String>[...widget.items, item]);
      text.clear();
    }
  }
}

/// The items of a list, each renamed, moved up or down, or removed — what a model's batches and a
/// planner's list both are (plan 34, S-208).
class EditableItems extends StatelessWidget {
  const EditableItems({
    required this.items,
    required this.onChanged,
    this.enabled = true,
    super.key,
  });

  final List<String> items;
  final ValueChanged<List<String>> onChanged;
  final bool enabled;

  List<String> _moved(int from, int to) => List<String>.of(items)
    ..insert(to, items[from])
    ..removeAt(from < to ? from : from + 1);

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    return ListBody(
      children: <Widget>[
        for (int index = 0; index < items.length; index += 1)
          ListTile(
            key: ValueKey<String>('item-$index'),
            contentPadding: EdgeInsets.zero,
            title: Text(l10n.workflowListItemNumbered(index + 1, items[index])),
            trailing: Wrap(
              children: <Widget>[
                IconButton(
                  tooltip: l10n.workflowListRename(index + 1),
                  icon: const Icon(Icons.edit_outlined),
                  onPressed: enabled ? () => unawaited(_rename(context, index)) : null,
                ),
                IconButton(
                  tooltip: l10n.workflowListUp(index + 1),
                  icon: const Icon(Icons.arrow_upward),
                  onPressed: !enabled || index == 0
                      ? null
                      : () => onChanged(_moved(index, index - 1)),
                ),
                IconButton(
                  tooltip: l10n.workflowListDown(index + 1),
                  icon: const Icon(Icons.arrow_downward),
                  onPressed: !enabled || index == items.length - 1
                      ? null
                      : () => onChanged(_moved(index, index + 2)),
                ),
                IconButton(
                  tooltip: l10n.workflowListRemove(index + 1),
                  icon: const Icon(Icons.close),
                  onPressed: enabled
                      ? () => onChanged(<String>[
                          for (int at = 0; at < items.length; at += 1)
                            if (at != index) items[at],
                        ])
                      : null,
                ),
              ],
            ),
          ),
      ],
    );
  }

  Future<void> _rename(BuildContext context, int index) async {
    final String? renamed = await showDialog<String>(
      context: context,
      builder: (BuildContext _) => _RenameDialog(number: index + 1, text: items[index]),
    );
    if (renamed != null && renamed.isNotEmpty) {
      onChanged(<String>[
        for (int at = 0; at < items.length; at += 1) at == index ? renamed : items[at],
      ]);
    }
  }
}

/// A new name for an item — the dialog owns its text, so it outlives its own closing.
class _RenameDialog extends StatefulWidget {
  const _RenameDialog({required this.number, required this.text});

  final int number;
  final String text;

  @override
  State<_RenameDialog> createState() => _RenameDialogState();
}

class _RenameDialogState extends State<_RenameDialog> with OwnedText<_RenameDialog> {
  @override
  String get initialText => widget.text;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    return AlertDialog(
      title: Text(l10n.workflowListRename(widget.number)),
      content: TextField(controller: text, autofocus: true),
      actions: <Widget>[
        TextButton(
          onPressed: () => Navigator.of(context).pop(),
          child: Text(l10n.workflowRemedyCancel),
        ),
        FilledButton(
          onPressed: () => Navigator.of(context).pop(text.text.trim()),
          child: Text(l10n.workflowListRenameConfirm),
        ),
      ],
    );
  }
}

/// Fields one under the other, each as wide as the form.
class _Stacked extends StatelessWidget {
  const _Stacked({required this.children});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    spacing: Tokens.spaceSm,
    children: children,
  );
}
