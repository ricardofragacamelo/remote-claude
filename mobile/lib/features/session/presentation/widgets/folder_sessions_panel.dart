/// The side menu of the session screen: the sessions of its folder (plan 10, F9, D-26) and, under
/// them, the actions of the session that were the `⋯` of the bar (plan 30, D-02).
///
/// The sessions of the folder open in the app, in the order they entered; the one on screen
/// marked; a new one at the top; every session of the folder at the bottom. Switching replaces the
/// screen rather than stacking it, and the others stay attached — that is what the registry is for.
/// While the folder is not known, only the actions are there.
library;

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:remote_claude/core/navigation/routes.dart';
import 'package:remote_claude/core/widgets/side_menu.dart';
import 'package:remote_claude/features/permission/permission.dart';
import 'package:remote_claude/features/session/presentation/providers/live_session_controller.dart';
import 'package:remote_claude/features/session/presentation/providers/open_sessions.dart';
import 'package:remote_claude/features/session/presentation/widgets/session_menu.dart';
import 'package:remote_claude/features/session/presentation/widgets/status_chip.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// The last segment of [path], as the folders home names a folder.
String _nameOf(String path) {
  final Iterable<String> segments = path.split('/').where((String each) => each.isNotEmpty);
  return segments.isEmpty ? path : segments.last;
}

/// Whether a session of [folder] other than [current] has questions waiting — what lights the
/// folder icon of the bar (B-46).
bool waitingElsewhere(WidgetRef ref, String folder, String current) => ref
    .watch(openSessionsProvider.select((Map<String, List<String>> open) => open[folder]))
    .orEmpty
    .where((String id) => id != current)
    .any((String id) => ref.watch(permissionQueueControllerProvider(id)).pending.isNotEmpty);

extension on List<String>? {
  List<String> get orEmpty => this ?? const <String>[];
}

/// The menu of [current], whose folder is [folder] — `null` while the session has not said it.
class FolderSessionsPanel extends ConsumerWidget {
  const FolderSessionsPanel({
    required this.folder,
    required this.current,
    required this.screen,
    super.key,
  });

  final String? folder;
  final String current;

  /// The session screen — where what an item opens goes, once the menu is gone.
  final BuildContext screen;

  /// The ☰ of the session screen, lit when another session of [folder] than [current] waits for
  /// an answer (B-46).
  static Widget button({required String? folder, required String current}) => Consumer(
    builder: (BuildContext context, WidgetRef ref, Widget? _) {
      final String? at = folder;

      return SideMenuButton(
        lit: at != null && waitingElsewhere(ref, at, current),
        litTooltip: AppLocalizations.of(context).folderPanelWaitingElsewhere,
      );
    },
  );

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final String? at = folder;

    return SideMenu(
      title: at == null ? null : AppLocalizations.of(context).folderPanelTitle(_nameOf(at)),
      children: <Widget>[
        if (at != null) ..._sessionsOf(context, ref, at),
        SessionMenu(sessionId: current, folder: at, screen: screen),
      ],
    );
  }

  /// A new session, the sessions of [at] open in the app, and the folder's screen.
  List<Widget> _sessionsOf(BuildContext context, WidgetRef ref, String at) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final List<String> sessions = ref
        .watch(openSessionsProvider.select((Map<String, List<String>> open) => open[at]))
        .orEmpty;

    return <Widget>[
      SideMenuItem(
        icon: const Icon(Icons.add_comment_outlined),
        label: l10n.folderNewSession,
        onTap: () => unawaited(screen.push(draftRouteFor(at))),
      ),
      const Divider(),
      for (final String id in sessions)
        _SessionRow(sessionId: id, current: id == current, screen: screen),
      const Divider(),
      SideMenuItem(
        icon: const Icon(Icons.folder_open),
        label: l10n.folderPanelAll,
        onTap: () => screen.go(folderRouteFor(at)),
      ),
      const Divider(),
    ];
  }
}

/// One session of the panel: the dot and the word of the bar's chip, its model, and the questions
/// waiting in it — in words and an icon, never by colour alone.
class _SessionRow extends ConsumerWidget {
  const _SessionRow({required this.sessionId, required this.current, required this.screen});

  final String sessionId;
  final bool current;
  final BuildContext screen;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final int waiting = ref.watch(permissionQueueControllerProvider(sessionId)).pending.length;
    final SessionStanding standing = watchStanding(ref, sessionId, waiting: waiting);
    final ColorScheme scheme = Theme.of(context).colorScheme;
    final String model =
        ref.watch(
          liveSessionControllerProvider(
            sessionId,
          ).select((LiveSession live) => live.conversation.facts.model),
        ) ??
        '';

    return ListTile(
      selected: current,
      leading: Icon(Icons.circle, size: 12, color: standingColour(scheme, standing)),
      title: Text(model.isEmpty ? standingWord(l10n, standing) : model),
      subtitle: Text(
        <String>[
          standingWord(l10n, standing),
          if (current) l10n.folderPanelCurrent,
          if (waiting > 0) l10n.foldersPending(waiting),
        ].join(' · '),
      ),
      trailing: waiting > 0 ? Icon(Icons.warning_amber, color: scheme.tertiary) : null,
      onTap: () => closeSideMenuThen(context, () {
        if (!current) {
          // Replaced, not pushed: "back" leaves for the folder, not for the session before (S-168).
          screen.pushReplacement(sessionRouteFor(sessionId));
        }
      }),
      onLongPress: () => unawaited(_actions(context, ref, l10n)),
    );
  }

  /// "Close in the app", which ends nothing, and "End", with the confirmation of the `⋯` menu.
  Future<void> _actions(BuildContext context, WidgetRef ref, AppLocalizations l10n) =>
      showModalBottomSheet<void>(
        context: context,
        showDragHandle: true,
        builder: (BuildContext sheet) => SafeArea(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              ListTile(
                leading: const Icon(Icons.close),
                title: Text(l10n.sessionCloseInApp),
                subtitle: Text(l10n.sessionCloseInAppNote),
                onTap: () {
                  Navigator.of(sheet).pop();
                  ref.read(openSessionsProvider.notifier).close(sessionId);
                },
              ),
              ListTile(
                leading: Icon(Icons.power_settings_new, color: Theme.of(sheet).colorScheme.error),
                title: Text(l10n.sessionMenuEnd),
                onTap: () {
                  Navigator.of(sheet).pop();
                  unawaited(confirmEnd(context, sessionId));
                },
              ),
            ],
          ),
        ),
      );
}
