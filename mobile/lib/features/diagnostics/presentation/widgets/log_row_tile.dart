/// One row of the log (plan 18, B-38, S-136): a line — the time, the level, the module, the `op`
/// and the message, opened into its JSON with copy — or a divider of the follow (S-141).
///
/// `[REDACTED]` is a mark with its explanation and no way to reveal it: what the redaction removed
/// never came to the phone. A cut line and a line that was not JSON are marked too.
library;

import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:remote_claude/core/navigation/routes.dart';
import 'package:remote_claude/core/theme/app_theme.dart';
import 'package:remote_claude/core/widgets/copy_text.dart';
import 'package:remote_claude/core/widgets/date_and_time.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/diagnostic_report.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_line.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_view.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// The row of [row].
class LogRowTile extends StatelessWidget {
  const LogRowTile({required this.row, super.key});

  final LogRow row;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);

    return switch (row) {
      LineRow(:final LogLine line) => LogLineTile(line: line),
      GapRow(:final int count, :final DateTime at) => _Divider(
        l10n.diagnosticsLogsDividerGap(dateAndTime(context, at), '$count'),
      ),
      ResetRow(:final LogResetReason reason, :final DateTime at) => _Divider(
        reason == LogResetReason.disabled
            ? l10n.diagnosticsLogsDividerDisabled(dateAndTime(context, at))
            : l10n.diagnosticsLogsDividerRestarted(dateAndTime(context, at)),
      ),
    };
  }
}

/// A divider of the follow, translated — never an invented line.
class _Divider extends StatelessWidget {
  const _Divider(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: Tokens.spaceSm),
    child: Row(
      children: <Widget>[
        const Expanded(child: Divider()),
        Flexible(
          flex: 4,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: Tokens.spaceSm),
            child: Text(text, style: Theme.of(context).textTheme.labelSmall),
          ),
        ),
        const Expanded(child: Divider()),
      ],
    ),
  );
}

/// One line: folded to its summary, opened into its JSON by a tap.
class LogLineTile extends StatefulWidget {
  const LogLineTile({required this.line, super.key});

  final LogLine line;

  @override
  State<LogLineTile> createState() => _LogLineTileState();
}

class _LogLineTileState extends State<LogLineTile> {
  bool _open = false;

  @override
  Widget build(BuildContext context) {
    final LogLine line = widget.line;
    final ThemeData theme = Theme.of(context);
    final DateTime? time = line.time;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        InkWell(
          onTap: () => setState(() => _open = !_open),
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: Tokens.touchTarget),
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: Tokens.spaceSm / 2),
              child: Wrap(
                spacing: Tokens.spaceSm,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: <Widget>[
                  if (time != null) Text(_clock(time), style: identifierStyle(context)),
                  _LevelChip(level: line.level),
                  if (line.module != null) Text(line.module!, style: theme.textTheme.labelMedium),
                  if (line.op != null) Text(line.op!, style: identifierStyle(context)),
                  ..._marks(context, line),
                  Text(line.msg, maxLines: _open ? null : 2, overflow: TextOverflow.fade),
                ],
              ),
            ),
          ),
        ),
        if (_open) _Opened(line: line),
        const Divider(height: 1),
      ],
    );
  }

  String _clock(DateTime time) {
    final DateTime local = time.toLocal();
    String two(int value) => value.toString().padLeft(2, '0');
    return '${two(local.hour)}:${two(local.minute)}:${two(local.second)}';
  }
}

/// The marks of a line: redacted, cut, not JSON — each with its explanation.
List<Widget> _marks(BuildContext context, LogLine line) {
  final AppLocalizations l10n = AppLocalizations.of(context);

  return <Widget>[
    if (line.redacted > 0)
      _Mark(
        text: l10n.diagnosticsLogsMarkRedacted,
        tip: l10n.diagnosticsLogsRedactedCount('${line.redacted}'),
      ),
    if (line.truncated)
      _Mark(text: l10n.diagnosticsLogsMarkTruncated, tip: l10n.diagnosticsLogsMarkTruncatedTip),
    if (line.unparsed)
      _Mark(text: l10n.diagnosticsLogsMarkUnparsed, tip: l10n.diagnosticsLogsMarkUnparsedTip),
  ];
}

/// A mark, with what it means on a long press and to a screen reader.
class _Mark extends StatelessWidget {
  const _Mark({required this.text, required this.tip});

  final String text;
  final String tip;

  @override
  Widget build(BuildContext context) => Tooltip(
    message: tip,
    child: Text(
      text,
      style: Theme.of(context).textTheme.labelSmall?.copyWith(
        color: Theme.of(context).colorScheme.tertiary,
        fontFamily: 'monospace',
      ),
    ),
  );
}

/// The level of a line: a word on a tone — never the tone alone.
class _LevelChip extends StatelessWidget {
  const _LevelChip({required this.level});

  final LogLevel level;

  @override
  Widget build(BuildContext context) {
    final ColorScheme scheme = Theme.of(context).colorScheme;
    final Color colour = level.isFailure
        ? scheme.error
        : level == LogLevel.warn
        ? scheme.tertiary
        : scheme.outline;

    return Text(
      level.name,
      style: Theme.of(
        context,
      ).textTheme.labelSmall?.copyWith(color: colour, fontWeight: FontWeight.bold),
    );
  }
}

/// A line opened: its JSON, the copies, and the way to its trace.
class _Opened extends StatelessWidget {
  const _Opened({required this.line});

  final LogLine line;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final String? traceId = line.traceId;

    return Padding(
      padding: const EdgeInsets.only(left: Tokens.spaceSm, bottom: Tokens.spaceSm),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          JsonTree(value: line.toJson()),
          OverflowBar(
            spacing: Tokens.spaceSm,
            children: <Widget>[
              TextButton.icon(
                onPressed: () => unawaited(copyText(context, jsonEncode(line.toJson()))),
                label: Text(l10n.diagnosticsLogsMenuCopyLine),
                icon: const Icon(Icons.copy),
              ),
              if (traceId != null)
                TextButton.icon(
                  icon: const Icon(Icons.account_tree_outlined),
                  label: Text(l10n.diagnosticsLogsMenuOpenTrace),
                  onPressed: () => unawaited(context.push(logsTraceRouteFor(traceId))),
                ),
            ],
          ),
        ],
      ),
    );
  }
}

/// Copies [text], and says so.
Future<void> copyText(BuildContext context, String text) =>
    copyAndSay(context, text, AppLocalizations.of(context).diagnosticsLogsCopied);

/// A JSON value as a tree: every leaf with its path, and a copy of its value.
class JsonTree extends StatelessWidget {
  const JsonTree({required this.value, super.key, this.path = ''});

  final Object? value;
  final String path;

  @override
  Widget build(BuildContext context) {
    final Object? node = value;
    final Iterable<MapEntry<String, Object?>> children = switch (node) {
      Map<Object?, Object?>() => node.entries.map(
        (MapEntry<Object?, Object?> entry) =>
            MapEntry<String, Object?>('${entry.key}', entry.value),
      ),
      List<Object?>() => node.asMap().entries.map(
        (MapEntry<int, Object?> entry) => MapEntry<String, Object?>('[${entry.key}]', entry.value),
      ),
      _ => const <MapEntry<String, Object?>>[],
    };

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        for (final MapEntry<String, Object?> child in children)
          child.value is Map || child.value is List
              ? Padding(
                  padding: const EdgeInsets.only(left: Tokens.spaceSm),
                  child: ExpansionTile(
                    dense: true,
                    tilePadding: EdgeInsets.zero,
                    title: Text(child.key, style: identifierStyle(context)),
                    children: <Widget>[JsonTree(value: child.value, path: _join(child.key))],
                  ),
                )
              : _Leaf(path: _join(child.key), value: child.value),
      ],
    );
  }

  String _join(String key) => path.isEmpty || key.startsWith('[') ? '$path$key' : '$path.$key';
}

/// One value of the tree, with its copy.
class _Leaf extends StatelessWidget {
  const _Leaf({required this.path, required this.value});

  final String path;
  final Object? value;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final String text = value is String ? value! as String : jsonEncode(value);
    final Widget shown = Text('$path: $text', style: identifierStyle(context));

    return Row(
      children: <Widget>[
        Expanded(
          child: text.contains(redactedMark)
              ? Tooltip(message: l10n.diagnosticsLogsMarkRedactedTip, child: shown)
              : shown,
        ),
        IconButton(
          tooltip: l10n.diagnosticsLogsCopyValue(path),
          icon: const Icon(Icons.copy, size: 18),
          onPressed: () => unawaited(copyText(context, text)),
        ),
      ],
    );
  }
}
