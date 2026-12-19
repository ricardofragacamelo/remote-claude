/// Reads the workflows' bodies as the app's entities — the generated types are the wire, kept out of
/// the domain like every other mapper of the app. A row this build cannot read is dropped, never
/// the whole list; a body that is not one is `null`, which the repository turns into a failure.
library;

import 'package:remote_claude/core/network/contracts/protocol.g.dart' as wire;
import 'package:remote_claude/core/network/wire_body.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_item.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_schedule.dart';

/// `GET /workflows` as the list.
WorkflowList? workflowListFrom(Object? body) => readBody(body, (Map<String, Object?> json) {
  final wire.WorkflowListPayload page = wire.WorkflowListPayload.fromJson(json);
  return WorkflowList(
    items: <WorkflowItem>[for (final wire.WorkflowSummary item in page.items) _itemFrom(item)],
    paused: page.paused,
    held: page.held,
  );
});

WorkflowItem _itemFrom(wire.WorkflowSummary item) {
  final wire.WorkflowSummaryLastRun? last = item.lastRun;
  return WorkflowItem(
    id: item.id,
    name: item.name,
    latestVersion: item.latestVersion,
    activeVersion: item.activeVersion,
    valid: item.valid,
    lastRun: last == null ? null : WorkflowLastRun(id: last.id, status: last.status),
    conflictsWith: <String>[
      for (final wire.WorkflowAnswerer other
          in item.conflictsWith ?? const <wire.WorkflowAnswerer>[])
        other.workflowName,
    ],
    schedule: scheduleOf(item.schedule),
  );
}

/// The schedule block of the wire (plan 37, B-17) — `null` without one. A miss whose time does not
/// read is dropped, never the block.
WorkflowSchedule? scheduleOf(wire.WorkflowSchedule? schedule) => schedule == null
    ? null
    : WorkflowSchedule(
        cron: schedule.cron,
        timezone: schedule.timezone,
        nextFireAt: _instantOf(schedule.nextFireAt),
        lastFiredAt: _instantOf(schedule.lastFiredAt),
        missed: <ScheduleMiss>[
          for (final wire.WorkflowScheduleMiss miss in schedule.missed)
            if (_instantOf(miss.at) case final DateTime at)
              ScheduleMiss(at: at, reason: miss.reason, skipped: miss.skipped),
        ],
      );

/// An ISO instant, in UTC — `null` for none, or for one that does not read.
DateTime? _instantOf(String? iso) => iso == null ? null : DateTime.tryParse(iso)?.toUtc();

/// `GET /workflows/:id` as one workflow.
WorkflowDetail? workflowDetailFrom(Object? body) => readBody(body, (Map<String, Object?> json) {
  final wire.WorkflowDetailPayload detail = wire.WorkflowDetailPayload.fromJson(json);
  return WorkflowDetail(
    id: detail.id,
    name: detail.name,
    latestVersion: detail.latest.head.number,
    latestValid: detail.latest.head.valid,
    active: _activationOf(detail.active),
    lastActivation: _activationOf(detail.lastActivation),
    schedule: scheduleOf(detail.schedule),
  );
});

WorkflowActivation? _activationOf(wire.WorkflowActivation? activation) => activation == null
    ? null
    : WorkflowActivation(version: activation.version, contentHash: activation.contentHash);

/// The inputs of `GET /workflows/:id/versions/:number` — none, for a version with no outline.
List<RunInput>? runInputsFrom(Object? body) => readBody(body, (Map<String, Object?> json) {
  final wire.WorkflowVersion version = wire.WorkflowVersion.fromJson(json);
  return <RunInput>[
    for (final wire.WorkflowOutlineInputsItem input
        in version.check.outline?.inputs ?? const <wire.WorkflowOutlineInputsItem>[])
      RunInput(
        name: input.name,
        type: _typeOf(input.type),
        label: input.label,
        defaultValue: input.defaultValue,
        options: input.options,
        mandatory: input.mandatory,
        example: input.example,
      ),
  ];
});

RunInputType _typeOf(String type) => switch (type) {
  'text' => RunInputType.text,
  'number' => RunInputType.number,
  'boolean' => RunInputType.boolean,
  'enum' => RunInputType.choice,
  'path' => RunInputType.path,
  'list' => RunInputType.list,
  _ => RunInputType.unknown,
};

/// `PUT /workflows/pause` applied to [list].
WorkflowList? pausedFrom(Object? body, WorkflowList list) =>
    readBody(body, (Map<String, Object?> json) {
      final wire.WorkflowPausePayload pause = wire.WorkflowPausePayload.fromJson(json);
      return list.copyWith(paused: pause.paused, held: pause.held);
    });

/// `POST /workflows/:id/runs` — started, or held.
RunStart? runStartFrom(Object? body) => readBody(body, (Map<String, Object?> json) {
  final wire.WorkflowRunStartedPayload started = wire.WorkflowRunStartedPayload.fromJson(json);
  return RunStart(runId: started.runId, held: started.held);
});

/// The body of a run by hand: the values the form holds, read as each input's type asks — an
/// empty one is left out, for its default.
Map<String, Object?> runBodyOf(List<RunInput> inputs, Map<String, String> values) =>
    <String, Object?>{
      'inputs': <String, Object?>{
        for (final RunInput input in inputs)
          if ((values[input.name] ?? '').trim().isNotEmpty)
            input.name: _valueOf(input.type, values[input.name]!.trim()),
      },
    };

Object _valueOf(RunInputType type, String raw) => switch (type) {
  RunInputType.number => num.tryParse(raw) ?? raw,
  RunInputType.boolean => raw == 'true',
  RunInputType.list => <String>[
    for (final String line in raw.split('\n'))
      if (line.trim().isNotEmpty) line.trim(),
  ],
  _ => raw,
};
