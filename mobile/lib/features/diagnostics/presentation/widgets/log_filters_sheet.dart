/// The filters of the logs, in a bottom sheet (plan 18, B-38, S-139): the level by facets with their
/// counts, exactly some levels, the module and the operation by facets — every operation of the
/// agent among them —, a period by shortcuts, terms with `!`, and the id chips, each removable; and
/// "clear". Nothing is sent until "apply": a draft changes nothing on screen.
library;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:remote_claude/core/theme/app_theme.dart';
import 'package:remote_claude/core/widgets/agent_names.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_line.dart';
import 'package:remote_claude/features/diagnostics/presentation/providers/logs_controller.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// How far back a shortcut of the period reaches; "since the restart" is the whole buffer.
enum PeriodShortcut {
  last15m(Duration(minutes: 15)),
  lastHour(Duration(hours: 1)),
  sinceRestart(null);

  const PeriodShortcut(this.reach);

  final Duration? reach;
}

/// The sheet: a draft of [initial], handed back by [onApply].
class LogFiltersSheet extends ConsumerStatefulWidget {
  const LogFiltersSheet({required this.initial, required this.onApply, super.key});

  final LogFilter initial;
  final ValueChanged<LogFilter> onApply;

  @override
  ConsumerState<LogFiltersSheet> createState() => _LogFiltersSheetState();
}

class _LogFiltersSheetState extends ConsumerState<LogFiltersSheet> {
  late LogFilter _draft = widget.initial;
  late final TextEditingController _terms = TextEditingController(text: widget.initial.q);

  @override
  void dispose() {
    _terms.dispose();
    super.dispose();
  }

  /// Edits the draft as it is **now** — never as it was when a control was built: typing in the
  /// terms does not rebuild the sheet, and a selector built before would drop what was typed.
  void _edit(LogFilter Function(LogFilter draft) edit) => setState(() => _draft = edit(_draft));

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final LogFacets facets =
        ref.watch(logFacetsProvider(widget.initial)).value ?? const LogFacets();

    return ListView(
      shrinkWrap: true,
      padding: const EdgeInsets.all(Tokens.spaceMd),
      children: <Widget>[
        Text(l10n.diagnosticsLogsFilters, style: Theme.of(context).textTheme.titleMedium),
        _LevelPicker(draft: _draft, facets: facets, onEdit: _edit),
        _FacetPicker(
          label: l10n.diagnosticsLogsModule,
          all: l10n.diagnosticsLogsAllModules,
          value: _draft.module,
          facets: facets.modules,
          onChange: (String? module) => _edit((LogFilter d) => d.copyWith(module: module)),
        ),
        _FacetPicker(
          label: l10n.diagnosticsLogsOp,
          all: l10n.diagnosticsLogsAllOps,
          value: _draft.op,
          facets: facets.ops,
          engineOps: l10n.diagnosticsLogsEngineOps(agentNameIn(context)),
          onChange: (String? op) => _edit((LogFilter d) => d.copyWith(op: op)),
        ),
        _PeriodPicker(draft: _draft, onEdit: _edit),
        TextField(
          controller: _terms,
          decoration: InputDecoration(
            labelText: l10n.diagnosticsLogsTerms,
            helperText: l10n.diagnosticsLogsTermsHint,
            helperMaxLines: 3,
          ),
          onChanged: (String q) => _draft = _draft.copyWith(q: q),
        ),
        _IdChips(draft: _draft, onEdit: _edit),
        const SizedBox(height: Tokens.spaceMd),
        Wrap(
          spacing: Tokens.spaceSm,
          alignment: WrapAlignment.end,
          children: <Widget>[
            TextButton(
              onPressed: () {
                _terms.clear();
                _edit((LogFilter _) => const LogFilter());
              },
              child: Text(l10n.diagnosticsLogsClearFilters),
            ),
            FilledButton(
              onPressed: () => widget.onApply(_draft),
              child: Text(l10n.diagnosticsLogsApplyFilters),
            ),
          ],
        ),
      ],
    );
  }
}

/// The lowest level, and exactly some levels — each with how many lines it has.
/// How a part of the sheet changes the draft: by an edit of the draft as it is now.
typedef DraftEdit = void Function(LogFilter Function(LogFilter draft) edit);

class _LevelPicker extends StatelessWidget {
  const _LevelPicker({required this.draft, required this.facets, required this.onEdit});

  final LogFilter draft;
  final LogFacets facets;
  final DraftEdit onEdit;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    String counted(LogLevel level) {
      final LogFacet? facet = facets.levels
          .where((LogFacet each) => each.value == level.name)
          .firstOrNull;
      return facet == null
          ? level.name
          : l10n.diagnosticsLogsFacetOption(level.name, '${facet.count}');
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        DropdownButtonFormField<LogLevel?>(
          initialValue: draft.level,
          isExpanded: true,
          decoration: InputDecoration(labelText: l10n.diagnosticsLogsMinLevel),
          items: <DropdownMenuItem<LogLevel?>>[
            DropdownMenuItem<LogLevel?>(child: Text(l10n.diagnosticsLogsAnyLevel)),
            for (final LogLevel level in LogLevel.values)
              DropdownMenuItem<LogLevel?>(value: level, child: Text(counted(level))),
          ],
          onChanged: (LogLevel? level) => onEdit((LogFilter d) => d.copyWith(level: level)),
        ),
        Text(l10n.diagnosticsLogsOnlyLevels),
        Wrap(
          spacing: Tokens.spaceSm,
          children: <Widget>[
            for (final LogLevel level in LogLevel.values)
              FilterChip(
                label: Text(level.name),
                selected: draft.levels.contains(level),
                onSelected: (bool on) => onEdit(
                  (LogFilter d) => d.copyWith(
                    levels: on
                        ? <LogLevel>[...d.levels, level]
                        : d.levels.where((LogLevel each) => each != level).toList(),
                  ),
                ),
              ),
          ],
        ),
      ],
    );
  }
}

/// A selector by facets: "every one", and each value with its count — nobody types a technical name.
class _FacetPicker extends StatelessWidget {
  const _FacetPicker({
    required this.label,
    required this.all,
    required this.value,
    required this.facets,
    required this.onChange,
    this.engineOps,
  });

  final String label;
  final String all;
  final String? value;
  final List<LogFacet> facets;
  final ValueChanged<String?> onChange;

  /// The label of `engine.` — every operation of the agent (D-35) —, offered when one is there.
  final String? engineOps;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final String? agentOps = engineOps;
    final bool hasEngine = facets.any((LogFacet facet) => facet.value.startsWith('engine.'));
    final Set<String> offered = <String>{
      for (final LogFacet facet in facets) facet.value,
      if (agentOps != null && hasEngine) 'engine.',
    };

    return DropdownButtonFormField<String?>(
      initialValue: value == null || offered.contains(value) ? value : null,
      isExpanded: true,
      decoration: InputDecoration(labelText: label),
      items: <DropdownMenuItem<String?>>[
        DropdownMenuItem<String?>(child: Text(all)),
        if (agentOps != null && hasEngine)
          DropdownMenuItem<String?>(value: 'engine.', child: Text(agentOps)),
        for (final LogFacet facet in facets)
          DropdownMenuItem<String?>(
            value: facet.value,
            child: Text(
              l10n.diagnosticsLogsFacetOption(facet.value, '${facet.count}'),
              overflow: TextOverflow.ellipsis,
            ),
          ),
      ],
      onChanged: onChange,
    );
  }
}

/// The period, by shortcuts.
class _PeriodPicker extends StatelessWidget {
  const _PeriodPicker({required this.draft, required this.onEdit});

  final LogFilter draft;
  final DraftEdit onEdit;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final Map<PeriodShortcut, String> labels = <PeriodShortcut, String>{
      PeriodShortcut.last15m: l10n.diagnosticsLogsPeriodLast15m,
      PeriodShortcut.lastHour: l10n.diagnosticsLogsPeriodLastHour,
      PeriodShortcut.sinceRestart: l10n.diagnosticsLogsPeriodSinceRestart,
    };

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Text(l10n.diagnosticsLogsPeriod),
        Wrap(
          spacing: Tokens.spaceSm,
          children: <Widget>[
            for (final PeriodShortcut shortcut in PeriodShortcut.values)
              ChoiceChip(
                label: Text(labels[shortcut]!),
                selected: shortcut.reach == null && draft.from == null,
                onSelected: (bool _) {
                  final Duration? reach = shortcut.reach;
                  onEdit(
                    (LogFilter d) => d.copyWith(
                      from: reach == null ? null : DateTime.now().toUtc().subtract(reach),
                    ),
                  );
                },
              ),
          ],
        ),
      ],
    );
  }
}

/// The ids of the filter — a trace, a session, a user — as chips, each taken out by its own control.
class _IdChips extends StatelessWidget {
  const _IdChips({required this.onEdit, required this.draft});

  final DraftEdit onEdit;
  final LogFilter draft;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final List<(String, String?, LogFilter Function(LogFilter))> chips =
        <(String, String?, LogFilter Function(LogFilter))>[
          (
            l10n.diagnosticsLogsChipTrace(draft.traceId ?? ''),
            draft.traceId,
            (LogFilter d) => d.copyWith(traceId: null),
          ),
          (
            l10n.diagnosticsLogsChipSession(draft.sessionId ?? ''),
            draft.sessionId,
            (LogFilter d) => d.copyWith(sessionId: null),
          ),
          (
            l10n.diagnosticsLogsChipUser(draft.userId ?? ''),
            draft.userId,
            (LogFilter d) => d.copyWith(userId: null),
          ),
        ];

    return Wrap(
      spacing: Tokens.spaceSm,
      children: <Widget>[
        for (final (String label, String? value, LogFilter Function(LogFilter) without) in chips)
          if (value != null)
            InputChip(
              label: Text(label),
              deleteButtonTooltipMessage: l10n.diagnosticsLogsRemoveChip(value),
              onDeleted: () => onEdit(without),
            ),
      ],
    );
  }
}
