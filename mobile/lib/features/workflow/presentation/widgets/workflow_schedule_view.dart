/// The schedule of a workflow on the phone (plan 37, B-17, S-100): in its row, the next time and the
/// newest miss; in its sheet, the next and the last time, the zone, and every miss with its reason.
///
/// The times are drawn in the zone of the phone. The app carries no zone database, so it cannot say
/// the same instant in the workflow's zone: it names that zone instead, under the times.
library;

import 'package:flutter/material.dart';
import 'package:remote_claude/core/theme/app_theme.dart';
import 'package:remote_claude/core/widgets/date_and_time.dart';
import 'package:remote_claude/core/widgets/note_line.dart';
import 'package:remote_claude/core/widgets/screen_context.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_schedule.dart';
import 'package:remote_claude/features/workflow/presentation/workflow_words.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// "Next: …", or why nothing is next.
String _nextText(BuildContext context, AppLocalizations l10n, WorkflowSchedule schedule) {
  final DateTime? next = schedule.nextFireAt;
  return next == null
      ? l10n.workflowSchedulePaused
      : l10n.workflowScheduleNext(dateAndTime(context, next));
}

/// What a miss stands for: its reason, and the earlier times it skipped.
String _missText(AppLocalizations l10n, ScheduleMiss miss) => <String>[
  missReasonText(l10n, miss.reason),
  if (miss.skipped > 0) l10n.workflowScheduleAndMore(miss.skipped),
].join(' · ');

/// The lines a row of the list adds for [schedule] of the workflow [workflowId].
class ScheduleLines extends StatelessWidget {
  const ScheduleLines({required this.workflowId, required this.schedule, super.key});

  final String workflowId;
  final WorkflowSchedule schedule;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final ScheduleMiss? miss = schedule.lastMiss;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        Text(
          _nextText(context, l10n, schedule),
          key: ValueKey<String>('workflow-schedule-next-$workflowId'),
        ),
        if (miss != null)
          Text(
            <String>[
              l10n.workflowScheduleMissed(schedule.missedCount),
              dateAndTime(context, miss.at),
              missReasonText(l10n, miss.reason),
            ].join(' · '),
            key: ValueKey<String>('workflow-schedule-missed-$workflowId'),
            style: TextStyle(color: Theme.of(context).colorScheme.error),
          ),
      ],
    );
  }
}

/// The schedule in the sheet of one workflow.
class ScheduleSection extends StatelessWidget {
  const ScheduleSection({required this.schedule, super.key});

  final WorkflowSchedule schedule;

  @override
  Widget build(BuildContext context) {
    final DateTime? last = schedule.lastFiredAt;
    final AppLocalizations l10n = context.l10n;
    final TextTheme text = context.theme.textTheme;

    return Column(
      key: const ValueKey<String>('workflow-schedule'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      spacing: Tokens.spaceSm,
      children: <Widget>[
        Row(
          spacing: Tokens.spaceSm,
          children: <Widget>[
            const Icon(Icons.schedule),
            Expanded(child: Text(l10n.workflowScheduleHeading, style: text.titleSmall)),
          ],
        ),
        Text(_nextText(context, l10n, schedule), style: text.bodyLarge),
        Text(
          last == null
              ? l10n.workflowScheduleNeverFired
              : l10n.workflowScheduleLast(dateAndTime(context, last)),
        ),
        NoteLine(l10n.workflowScheduleZoneTip(schedule.timezone)),
        if (schedule.missed.isNotEmpty) _MissedList(schedule: schedule),
      ],
    );
  }
}

/// The times that did not run, the newest first — folded under how many they are.
class _MissedList extends StatelessWidget {
  const _MissedList({required this.schedule});

  final WorkflowSchedule schedule;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final Color error = Theme.of(context).colorScheme.error;

    return ExpansionTile(
      key: const ValueKey<String>('workflow-missed-list'),
      tilePadding: EdgeInsets.zero,
      leading: Icon(Icons.event_busy, color: error),
      title: Text(
        l10n.workflowScheduleMissed(schedule.missedCount),
        style: TextStyle(color: error),
      ),
      subtitle: Text(l10n.workflowScheduleMissedTitle),
      expandedCrossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        Text(l10n.workflowScheduleMissedHelp, style: Theme.of(context).textTheme.bodySmall),
        for (final (int index, ScheduleMiss miss) in schedule.missed.indexed)
          ListTile(
            key: ValueKey<String>('workflow-miss-$index'),
            contentPadding: EdgeInsets.zero,
            dense: true,
            title: Text(dateAndTime(context, miss.at)),
            subtitle: Text(_missText(l10n, miss)),
          ),
      ],
    );
  }
}
