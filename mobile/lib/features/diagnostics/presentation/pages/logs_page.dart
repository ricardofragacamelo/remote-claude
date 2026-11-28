/// Logs — the backend's own log, beside the health, for whoever operates the installation (plan 18,
/// B-38, B-39, D-18).
///
/// Whether the person operates comes from `GET /diagnostics/capabilities`: somebody who does not sees
/// why the log is the operator's, and no query and no follow are ever sent for them (S-137). For an
/// operator: the backend's level, the bar of the follow, the list — only what is seen is built — with
/// "older lines" at its head and, while following with the list scrolled up, "N new lines" (S-140).
library;

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/core/error/failure_messages.dart';
import 'package:remote_claude/core/theme/app_theme.dart';
import 'package:remote_claude/core/widgets/agent_names.dart';
import 'package:remote_claude/core/widgets/app_screen.dart';
import 'package:remote_claude/core/widgets/date_and_time.dart';
import 'package:remote_claude/core/widgets/empty_view.dart';
import 'package:remote_claude/core/widgets/error_view.dart';
import 'package:remote_claude/core/widgets/loading_view.dart';
import 'package:remote_claude/core/widgets/message_strip.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_line.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_view.dart';
import 'package:remote_claude/features/diagnostics/presentation/providers/log_capabilities_controller.dart';
import 'package:remote_claude/features/diagnostics/presentation/providers/logs_controller.dart';
import 'package:remote_claude/features/diagnostics/presentation/providers/share_controller.dart';
import 'package:remote_claude/features/diagnostics/presentation/widgets/backend_level_panel.dart';
import 'package:remote_claude/features/diagnostics/presentation/widgets/diagnostics_help.dart';
import 'package:remote_claude/features/diagnostics/presentation/widgets/log_filters_sheet.dart';
import 'package:remote_claude/features/diagnostics/presentation/widgets/log_list_bar.dart';
import 'package:remote_claude/features/diagnostics/presentation/widgets/log_row_tile.dart';
import 'package:remote_claude/features/diagnostics/presentation/widgets/not_operator_notice.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// The logs screen, opened on [filter] — what the address carried.
class LogsPage extends ConsumerWidget {
  const LogsPage({this.filter = const LogFilter(), super.key});

  final LogFilter filter;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final AsyncValue<LogCapabilities> capabilities = ref.watch(logCapabilitiesControllerProvider);
    final Object? failure = capabilities.error;
    final LogCapabilities? known = capabilities.value;

    return AppScreen(
      title: l10n.diagnosticsLogsTitle,
      subtitle: l10n.diagnosticsNavLabel,
      actions: <Widget>[DiagnosticsHelp(tooltip: l10n.diagnosticsLogsHelpOpen, sections: _help)],
      body: switch ((failure, known)) {
        (final Object error, _) => ErrorView(
          failure: asFailure(error),
          onRetry: ref.read(logCapabilitiesControllerProvider.notifier).refresh,
        ),
        (null, null) => LoadingView(label: l10n.diagnosticsLogsLoading),
        (null, final LogCapabilities caps) when !caps.operator => NotOperatorNotice(
          operatorsConfigured: caps.operatorsConfigured,
        ),
        (null, final LogCapabilities caps) => OperatorLogs(filter: filter, capabilities: caps),
      },
    );
  }

  static List<(String, String)> _help(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final String agent = agentNameIn(context);

    return <(String, String)>[
      (l10n.diagnosticsLogsTitle, l10n.diagnosticsLogsHelpWhat),
      (l10n.diagnosticsLogsHelpOperatorHeading, l10n.diagnosticsLogsHelpStates),
      (l10n.diagnosticsLogsHelpRedactionHeading, l10n.diagnosticsLogsHelpRedactionBody),
      (l10n.diagnosticsHelpNotRecordedHeading, l10n.diagnosticsLogsHelpNotRecorded),
      (l10n.diagnosticsLogsHelpBufferHeading, l10n.diagnosticsLogsHelpBufferBody),
      (l10n.diagnosticsLogsHelpLevelsHeading, l10n.diagnosticsLogsHelpLevelsBody),
      (l10n.diagnosticsLogsHelpTraceHeading, l10n.diagnosticsLogsHelpTraceBody(agent)),
      (l10n.diagnosticsLogsHelpClientsHeading, l10n.diagnosticsLogsHelpClientsBody),
      (l10n.diagnosticsLogsHelpDeviceHeading, l10n.diagnosticsLogsHelpDeviceBody),
      (l10n.diagnosticsLogsHelpExportHeading, l10n.diagnosticsLogsHelpExportBody),
    ];
  }
}

/// The operator's view of the log.
class OperatorLogs extends ConsumerStatefulWidget {
  const OperatorLogs({required this.filter, required this.capabilities, super.key});

  final LogFilter filter;
  final LogCapabilities capabilities;

  @override
  ConsumerState<OperatorLogs> createState() => _OperatorLogsState();
}

class _OperatorLogsState extends ConsumerState<OperatorLogs> {
  final ScrollController _scroll = ScrollController();
  late final AppLifecycleListener _lifecycle;

  /// The lines followed when the person scrolled up — "N new lines" counts from it.
  int? _pausedAt;

  LogsController get _logs => ref.read(logsControllerProvider(widget.filter).notifier);

  @override
  void initState() {
    super.initState();
    _lifecycle = AppLifecycleListener(
      onStateChange: (AppLifecycleState s) => _logs.lifecycleChanged(s),
    );
    _scroll.addListener(_onScroll);
  }

  @override
  void dispose() {
    _lifecycle.dispose();
    _scroll.dispose();
    super.dispose();
  }

  /// Scrolling up pauses the automatic scroll; back at the end, it goes on.
  void _onScroll() {
    final bool atEnd = _scroll.position.extentAfter < Tokens.touchTarget;
    final int received = ref.read(logsControllerProvider(widget.filter)).view.received;

    if (atEnd && _pausedAt != null) {
      setState(() => _pausedAt = null);
    } else if (!atEnd && _pausedAt == null) {
      setState(() => _pausedAt = received);
    }
  }

  void _toEnd() {
    if (_scroll.hasClients) {
      _scroll.jumpTo(_scroll.position.maxScrollExtent);
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final LogsBoard board = ref.watch(logsControllerProvider(widget.filter));

    ref
      ..listen<int>(
        logsControllerProvider(widget.filter).select((LogsBoard b) => b.view.received),
        (int? before, int now) {
          if (_pausedAt == null && board.following) {
            WidgetsBinding.instance.addPostFrameCallback((Duration _) => _toEnd());
          }
        },
      )
      ..listen<ShareState>(shareControllerProvider, (ShareState? before, ShareState now) {
        _sayShare(context, l10n, now);
      });

    final int newLines = _pausedAt == null ? 0 : board.view.received - _pausedAt!;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        _Toolbar(filter: widget.filter, board: board),
        _BufferLine(capabilities: widget.capabilities),
        const BackendLevelPanel(),
        LogListBar(filter: widget.filter),
        Expanded(child: _list(l10n, board)),
        if (newLines > 0)
          TextButton.icon(
            icon: const Icon(Icons.arrow_downward),
            label: Text(l10n.diagnosticsLogsNewLines('$newLines')),
            onPressed: _toEnd,
          ),
      ],
    );
  }

  Widget _list(AppLocalizations l10n, LogsBoard board) {
    final LogView view = board.view;
    final Object? failure = view.failure;

    if (failure != null) {
      return ErrorView(failure: asFailure(failure), onRetry: _logs.reload);
    }
    if (view.status == LogViewStatus.loading) {
      return LoadingView(label: l10n.diagnosticsLogsLoading);
    }
    if (view.disabled) {
      return EmptyView(
        title: l10n.diagnosticsLogsDisabledTitle,
        description: l10n.diagnosticsLogsDisabledBody,
      );
    }
    if (view.rows.isEmpty) {
      return EmptyView(
        title: l10n.diagnosticsLogsEmptyTitle,
        description: l10n.diagnosticsLogsEmptyBody,
      );
    }

    final bool older = view.prevCursor != null;

    return Semantics(
      label: l10n.diagnosticsLogsListLabel,
      child: ListView.builder(
        controller: _scroll,
        padding: const EdgeInsets.symmetric(horizontal: Tokens.spaceSm),
        itemCount: view.rows.length + (older ? 1 : 0),
        itemBuilder: (BuildContext context, int index) {
          if (older && index == 0) {
            return _OlderLines(board: board, onTap: () => unawaited(_logs.loadOlder()));
          }
          final LogRow row = view.rows[index - (older ? 1 : 0)];
          return LogRowTile(key: ValueKey<String>(row.key), row: row);
        },
      ),
    );
  }

  void _sayShare(BuildContext context, AppLocalizations l10n, ShareState now) {
    final Failure? failure = now.failure;
    final String? text = failure != null
        ? failureText(context, failure)
        : now.sheetFailed
        ? l10n.diagnosticsShareFailed
        : null;
    if (text != null) {
      // The newest word replaces the one still on screen: a queue of old news says nothing.
      ScaffoldMessenger.maybeOf(context)
        ?..hideCurrentSnackBar()
        ..showSnackBar(SnackBar(content: Text(text)));
    }
  }
}

/// Filters, following and the export.
class _Toolbar extends ConsumerWidget {
  const _Toolbar({required this.filter, required this.board});

  final LogFilter filter;
  final LogsBoard board;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final LogsController logs = ref.read(logsControllerProvider(filter).notifier);
    final bool busy = ref.watch(shareControllerProvider.select((ShareState s) => s.busy));

    return Wrap(
      spacing: Tokens.spaceSm,
      crossAxisAlignment: WrapCrossAlignment.center,
      children: <Widget>[
        IconButton(
          tooltip: l10n.diagnosticsLogsFilters,
          isSelected: !board.filter.isEmpty,
          icon: const Icon(Icons.filter_list),
          onPressed: () => unawaited(
            showSheet<void>(
              context,
              (BuildContext sheet) => LogFiltersSheet(
                initial: board.filter,
                onApply: (LogFilter next) {
                  Navigator.of(sheet).pop();
                  logs.setFilter(next);
                },
              ),
            ),
          ),
        ),
        Semantics(
          toggled: board.following,
          child: IconButton(
            tooltip: board.following ? l10n.diagnosticsLogsFollowOff : l10n.diagnosticsLogsFollow,
            isSelected: board.following,
            icon: const Icon(Icons.play_circle_outline),
            selectedIcon: const Icon(Icons.pause_circle_outline),
            onPressed: () => logs.setFollowing(on: !board.following),
          ),
        ),
        IconButton(
          tooltip: l10n.diagnosticsLogsExport,
          icon: const Icon(Icons.ios_share),
          onPressed: busy
              ? null
              : () =>
                    unawaited(ref.read(shareControllerProvider.notifier).exportLogs(board.filter)),
        ),
      ],
    );
  }
}

/// Since when the buffer holds lines, and how many left it for lack of room (S-138).
class _BufferLine extends StatelessWidget {
  const _BufferLine({required this.capabilities});

  final LogCapabilities capabilities;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final LogBuffer? buffer = capabilities.buffer;
    final DateTime? started = buffer?.startedAt;

    if (buffer == null || started == null) {
      return const SizedBox.shrink();
    }

    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: Tokens.spaceSm),
      child: Text(
        '${l10n.diagnosticsLogsSince(dateAndTime(context, started))} · '
        '${l10n.diagnosticsLogsEvicted('${buffer.evicted}')}',
        style: Theme.of(context).textTheme.bodySmall,
      ),
    );
  }
}

/// "Older lines" at the head of the list — or why they did not come.
class _OlderLines extends StatelessWidget {
  const _OlderLines({required this.board, required this.onTap});

  final LogsBoard board;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final Failure? failure = board.olderFailure;

    return Column(
      children: <Widget>[
        TextButton(
          onPressed: board.loadingOlder ? null : onTap,
          child: Text(l10n.diagnosticsLogsOlder),
        ),
        if (failure != null) Text(failureText(context, failure)),
      ],
    );
  }
}
