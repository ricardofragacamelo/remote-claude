/// The workflows' bodies and frames as the backend sends them (plan 32, F8) — built for a test, each
/// field it needs overridable.
library;

Map<String, Object?> aWireSummary({
  String id = 'wf-1',
  String name = 'nightly',
  int latestVersion = 1,
  int? activeVersion = 1,
  bool valid = true,
  Map<String, Object?>? lastRun,
}) => <String, Object?>{
  'id': id,
  'name': name,
  'trigger': 'manual',
  'latestVersion': latestVersion,
  'activeVersion': activeVersion,
  'valid': valid,
  'activeValid': true,
  'lastRun': lastRun,
  'updatedAt': '2026-12-07T10:00:00.000Z',
};

Map<String, Object?> aWireVersion({
  int number = 1,
  List<Map<String, Object?>>? inputs,
  bool outline = true,
}) => <String, Object?>{
  'head': <String, Object?>{
    'number': number,
    'contentHash': 'hash-$number',
    'valid': true,
    'origin': 'import',
    'importedFileName': null,
    'createdAt': '2026-12-07T10:00:00.000Z',
    'createdBy': 'user-1',
  },
  'source': 'format: remote-claude/workflow@1',
  'format': 'remote-claude/workflow@1',
  'check': <String, Object?>{
    'valid': true,
    'errors': <Object?>[],
    'warnings': <Object?>[],
    'outline': outline
        ? <String, Object?>{
            'trigger': 'manual',
            'inputs': inputs ?? <Object?>[],
            'steps': <Object?>[],
          }
        : null,
  },
};

Map<String, Object?> aWireInput(
  String name,
  String type, {
  String? defaultValue,
  List<String> options = const <String>[],
  bool mandatory = false,
  String? example,
}) => <String, Object?>{
  'name': name,
  'type': type,
  'label': 'Label $name',
  'defaultValue': defaultValue,
  'options': options,
  'mandatory': mandatory,
  'example': example,
};

Map<String, Object?> aWireDetail({
  Map<String, Object?>? active,
  Map<String, Object?>? lastActivation,
  int latest = 2,
}) => <String, Object?>{
  'id': 'wf-1',
  'name': 'nightly',
  'latest': aWireVersion(number: latest),
  'active': active,
  'lastActivation': lastActivation,
  'outline': null,
};

Map<String, Object?> anActivation(int version) => <String, Object?>{
  'version': version,
  'contentHash': 'hash-$version',
  'activatedAt': '2026-12-07T10:00:00.000Z',
  'activatedBy': 'user-1',
};

Map<String, Object?> aWireCost({String amount = '0.10', String? budget}) => <String, Object?>{
  'amount': amount,
  'unit': 'USD',
  'budget': budget,
};

Map<String, Object?> aWireRunSummary({
  String id = 'run-1',
  String status = 'running',
  String? hold,
  String? startedAt = '2026-12-07T10:00:00.000Z',
  int? durationMs = 65000,
}) => <String, Object?>{
  'id': id,
  'workflowId': 'wf-1',
  'workflowName': 'nightly',
  'version': 1,
  'status': status,
  'trigger': 'manual',
  'startedAt': startedAt,
  'finishedAt': null,
  'cost': aWireCost(budget: '1.00'),
  'position': hold == null
      ? null
      : <String, Object?>{
          'step': 'review',
          'seq': 1,
          'item': null,
          'attempt': 1,
          'since': '2026-12-07T10:00:00.000Z',
          'hold': <String, Object?>{'kind': hold, 'by': 'user-1'},
        },
  'origin': 'local',
  'sessions': 1,
  'durationMs': durationMs,
};

Map<String, Object?> aWireError({
  String kind = 'sessionFailed',
  bool open = true,
  List<String> remediations = const <String>['retry', 'stop'],
  Map<String, Object?> params = const <String, Object?>{},
  String? details,
}) => <String, Object?>{
  'kind': kind,
  'messageKey': 'workflow.runError.$kind',
  'params': params,
  'details': details,
  'log': null,
  'diagnosis': null,
  'remediations': remediations,
  'open': open,
};

Map<String, Object?> aWireStep({
  int seq = 1,
  String status = 'succeeded',
  String? prompt = 'Review the change',
  Map<String, Object?>? output,
  Map<String, Object?>? error,
}) => <String, Object?>{
  'seq': seq,
  'step': 'review',
  'action': 'session.start',
  'item': null,
  'visit': 1,
  'attempt': 1,
  'status': status,
  'startedAt': null,
  'finishedAt': null,
  'durationMs': null,
  'cost': null,
  'session': null,
  'prompt': prompt,
  'output': output,
  'error': error,
  'guidance': null,
  'waitingFor': null,
};

Map<String, Object?> aWireRemediation({
  String action = 'retry',
  int? errorSeq = 2,
  String from = 'web',
}) => <String, Object?>{
  'at': '2026-12-07T10:05:00.000Z',
  'errorSeq': errorSeq,
  'action': action,
  'text': null,
  'by': 'user-1',
  'from': from,
  'outcome': null,
};

Map<String, Object?> aWireRun({
  String status = 'running',
  List<Map<String, Object?>>? steps,
  List<Map<String, Object?>>? decisions,
  List<Map<String, Object?>>? remediations,
}) => <String, Object?>{
  'format': 'remote-claude/run@1',
  'id': 'run-1',
  'workflow': <String, Object?>{'id': 'wf-1', 'name': 'nightly', 'version': 1, 'hash': 'hash-1'},
  'trigger': <String, Object?>{
    'on': 'manual',
    'by': 'user-1',
    'from': 'web',
    'at': '2026-12-07T10:00:00.000Z',
    'eventId': null,
    'data': <String, Object?>{},
  },
  'inputs': <String, Object?>{},
  'status': status,
  'position': null,
  'startedAt': '2026-12-07T10:00:00.000Z',
  'finishedAt': null,
  'durationMs': 3723000,
  'cost': aWireCost(),
  'sessions': 1,
  'depth': 0,
  'parentRunId': null,
  'limits': <String, Object?>{
    'maxDepth': 3,
    'maxRunsPerHour': 10,
    'timeoutMs': 60000,
    'maxCostUsd': null,
    'maxSessions': 5,
    'concurrency': 'queue',
    'maxParallel': 1,
    'maxVisits': 1,
  },
  'summary': null,
  'counts': <String, Object?>{'steps': 1, 'decisions': 0, 'remediations': 0, 'errors': 0},
  'steps': steps ?? <Map<String, Object?>>[aWireStep()],
  'decisions':
      decisions ??
      <Map<String, Object?>>[
        <String, Object?>{
          'id': 'd-1',
          'seq': 1,
          'step': 'ask',
          'title': 'Ship it?',
          'status': 'open',
          'answers': null,
          'by': null,
          'from': null,
          'at': null,
        },
      ],
  'remediations': remediations ?? <Map<String, Object?>>[],
  'origin': 'local',
};
