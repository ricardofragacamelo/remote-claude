/// The schedule of a workflow, as the list and one workflow carry it (plan 37, B-17, S-100): the next
/// and the last time in UTC, the misses newest first with how many each stands for, a miss whose
/// time does not read dropped — never the block —, and none without a schedule.
library;

import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/features/workflow/data/mappers/workflow_mapper.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_item.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_schedule.dart';

import '../../../../support/builders/workflow_wire.dart';

Map<String, Object?> _wireSchedule({
  String? next = '2026-12-19T12:00:00.000Z',
  String? last = '2026-12-18T12:00:00.000Z',
  List<Map<String, Object?>> missed = const <Map<String, Object?>>[],
}) => <String, Object?>{
  'cron': '0 9 * * *',
  'timezone': 'America/Sao_Paulo',
  'nextFireAt': next,
  'lastFiredAt': last,
  'missed': missed,
};

void main() {
  test('the list carries the block of a scheduled workflow, and none for another', () {
    final WorkflowList? list = workflowListFrom(<String, Object?>{
      'items': <Object?>[
        <String, Object?>{
          ...aWireSummary(),
          'schedule': _wireSchedule(
            missed: <Map<String, Object?>>[
              <String, Object?>{
                'at': '2026-12-18T09:00:00-03:00',
                'reason': 'paused',
                'skipped': 2,
              },
              <String, Object?>{'at': 'not a time', 'reason': 'rate', 'skipped': 0},
              <String, Object?>{'at': '2026-12-17T12:00:00Z', 'reason': 'later', 'skipped': 0},
            ],
          ),
        },
        aWireSummary(id: 'wf-2'),
      ],
      'paused': false,
      'held': 0,
    });

    final WorkflowSchedule schedule = list!.items.first.schedule!;
    expect(schedule.cron, '0 9 * * *');
    expect(schedule.timezone, 'America/Sao_Paulo');
    expect(schedule.nextFireAt, DateTime.utc(2026, 12, 19, 12));
    expect(schedule.lastFiredAt, DateTime.utc(2026, 12, 18, 12));
    expect(schedule.missed, <ScheduleMiss>[
      ScheduleMiss(at: DateTime.utc(2026, 12, 18, 12), reason: 'paused', skipped: 2),
      ScheduleMiss(at: DateTime.utc(2026, 12, 17, 12), reason: 'later'),
    ]);
    expect(schedule.missedCount, 4);
    expect(schedule.lastMiss?.reason, 'paused');
    expect(list.items.last.schedule, isNull);
  });

  test('paused and never fired: neither time, and no miss', () {
    final WorkflowDetail? detail = workflowDetailFrom(<String, Object?>{
      ...aWireDetail(),
      'schedule': _wireSchedule(next: null, last: null),
    });

    final WorkflowSchedule schedule = detail!.schedule!;
    expect(schedule.nextFireAt, isNull);
    expect(schedule.lastFiredAt, isNull);
    expect(schedule.missedCount, 0);
    expect(schedule.lastMiss, isNull);
    expect(workflowDetailFrom(aWireDetail())!.schedule, isNull);
    // The same block read twice is the same schedule: the list redraws only when it moved.
    expect(
      workflowDetailFrom(<String, Object?>{
        ...aWireDetail(),
        'schedule': _wireSchedule(next: null, last: null),
      })!.schedule,
      schedule,
    );
  });

  test('a miss counts itself and the times it skipped', () {
    expect(ScheduleMiss(at: DateTime.utc(2026), reason: 'rate').count, 1);
    expect(ScheduleMiss(at: DateTime.utc(2026), reason: 'rate', skipped: 5).count, 6);
  });
}
