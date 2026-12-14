/// The flow a test draws (plan 36, F5): one graph with every kind of node and of edge, a group of two
/// batches, and a run over it in the six states — as entities, and as the wire answers them.
library;

import 'package:remote_claude/features/workflow/workflow.dart';
import 'package:remote_claude/features/workflow_flow/domain/entities/flow_graph.dart';
import 'package:remote_claude/features/workflow_flow/domain/entities/run_flow.dart';

FlowNode _node(
  String id,
  NodeKind kind,
  (double, double, double, double) box, {
  String? name,
  String? group,
  int errors = 0,
  bool unreachable = false,
}) => FlowNode(
  id: id,
  name: name ?? (id.startsWith(r'$') ? '' : id),
  kind: kind,
  box: FlowBox(x: box.$1, y: box.$2, width: box.$3, height: box.$4),
  group: group,
  errors: errors,
  unreachable: unreachable,
);

/// The graph: a trigger, a session that branches to a decision or, otherwise, into a group of a fix
/// and a check that loops back, the end, a failure and a ghost.
FlowGraph aFlowGraph({bool collapsed = false}) => FlowGraph(
  width: 700,
  height: 520,
  nodes: <FlowNode>[
    _node(r'$trigger', NodeKind.trigger, (20, 20, 160, 56)),
    _node('review', NodeKind.session, (20, 120, 180, 64)),
    _node('approve', NodeKind.human, (20, 240, 180, 64)),
    _node('batches', NodeKind.group, (240, 100, 400, 300)),
    _node('fix', NodeKind.session, (260, 140, 160, 56), group: 'batches', errors: 2),
    _node('check', NodeKind.check, (260, 240, 160, 56), group: 'batches'),
    _node(r'$end', NodeKind.end, (20, 400, 120, 56)),
    _node(r'$fail', NodeKind.fail, (240, 440, 120, 56)),
    _node(
      r'$missing:ghost',
      NodeKind.missing,
      (440, 440, 120, 56),
      name: 'ghost',
      unreachable: true,
    ),
  ],
  edges: const <FlowEdge>[
    FlowEdge(
      id: 'e-next',
      from: r'$trigger',
      to: 'review',
      kind: EdgeKind.next,
      points: <FlowPoint>[FlowPoint(100, 76), FlowPoint(100, 120)],
    ),
    FlowEdge(
      id: 'e-branch',
      from: 'review',
      to: 'approve',
      kind: EdgeKind.branch,
      condition: 'steps.review.output.verdict = approved',
      points: <FlowPoint>[FlowPoint(110, 184), FlowPoint(110, 240)],
    ),
    FlowEdge(
      id: 'e-else',
      from: 'review',
      to: 'batches',
      kind: EdgeKind.otherwise,
      points: <FlowPoint>[FlowPoint(200, 152), FlowPoint(240, 152)],
    ),
    FlowEdge(
      id: 'e-loop',
      from: 'check',
      to: 'fix',
      kind: EdgeKind.loopBack,
      maxVisits: 3,
      points: <FlowPoint>[FlowPoint(420, 268), FlowPoint(460, 230), FlowPoint(420, 168)],
    ),
    FlowEdge(
      id: 'e-error',
      from: 'fix',
      to: r'$fail',
      kind: EdgeKind.error,
      points: <FlowPoint>[FlowPoint(300, 196), FlowPoint(300, 440)],
    ),
    FlowEdge(
      id: 'e-exhausted',
      from: 'check',
      to: r'$end',
      kind: EdgeKind.exhausted,
      points: <FlowPoint>[FlowPoint(260, 296), FlowPoint(80, 400)],
    ),
    FlowEdge(
      id: 'e-branch-bare',
      from: 'approve',
      to: r'$end',
      kind: EdgeKind.branch,
      points: <FlowPoint>[FlowPoint(80, 304), FlowPoint(80, 400)],
    ),
    FlowEdge(
      id: 'e-point',
      from: 'fix',
      to: 'check',
      kind: EdgeKind.next,
      points: <FlowPoint>[FlowPoint(340, 196)],
    ),
    FlowEdge(id: 'e-loose', from: 'approve', to: 'nowhere', kind: EdgeKind.next),
  ],
  groups: <FlowGroup>[
    FlowGroup(id: 'batches', children: const <String>['fix', 'check'], collapsed: collapsed),
  ],
);

/// The open error of `fix`, batch 1.
const FlowError aFlowError = FlowError(
  seq: 5,
  node: 'fix',
  item: 1,
  remediations: <String>['retry', 'stop', 'skipItem', 'editAndResume', 'retryWithGuidance'],
);

/// The run over [aFlowGraph]: the six states, the run at `approve`, batch 1 drawn, `fix` failed.
RunFlow aRunFlow({
  String runId = 'run-1',
  int? item = 1,
  FlowGraph? graph,
  List<FlowError> errors = const <FlowError>[aFlowError],
  bool imported = false,
  NodeState review = NodeState.done,
}) => RunFlow(
  runId: runId,
  workflowId: 'wf-1',
  version: 2,
  imported: imported,
  graph: graph ?? aFlowGraph(),
  states: <NodeRun>[
    const NodeRun(node: r'$trigger', state: NodeState.done, visits: 1, seqs: <int>[1]),
    NodeRun(node: 'review', state: review, visits: 2, seqs: const <int>[2, 3]),
    const NodeRun(node: 'approve', state: NodeState.waiting, visits: 1, current: true),
    const NodeRun(node: 'fix', state: NodeState.failed, visits: 1, seqs: <int>[5]),
    const NodeRun(node: 'check', state: NodeState.running, visits: 1),
    const NodeRun(node: r'$fail', state: NodeState.skipped),
    const NodeRun(node: r'$end', state: NodeState.notRun),
  ],
  walked: const <String, int>{'e-next': 1, 'e-branch': 1},
  items: const <FlowItem>[
    FlowItem(loop: 'batches', index: 0, label: 'part A', status: 'done'),
    FlowItem(loop: 'batches', index: 1, status: 'running'),
  ],
  item: item,
  current: 'approve',
  errors: errors,
);

/// The error of `fix` in the run's record.
const RunError aFixError = RunError(
  kind: 'sessionFailed',
  params: <String, String>{},
  remediations: <String>['retry', 'stop', 'skipItem', 'editAndResume', 'retryWithGuidance'],
  open: true,
  guidance: 'import the helper',
);

/// The entries of the record behind [aRunFlow]: `review` twice, `fix` once per batch.
const List<RunStep> flowSteps = <RunStep>[
  RunStep(seq: 1, step: r'$trigger', status: StepStatus.succeeded),
  RunStep(seq: 2, step: 'review', status: StepStatus.succeeded, output: 'needs work'),
  RunStep(seq: 3, step: 'review', status: StepStatus.succeeded, output: 'still needs work'),
  RunStep(seq: 4, step: 'fix', status: StepStatus.succeeded, itemIndex: 0),
  RunStep(seq: 5, step: 'fix', status: StepStatus.failed, itemIndex: 1, error: aFixError),
];

Map<String, Object?> _wireNode(
  String id,
  String kind, {
  String name = '',
  String? group,
  List<Object?> errors = const <Object?>[],
}) => <String, Object?>{
  'id': id,
  'name': name,
  'kind': kind,
  'action': null,
  'group': group,
  'params': <String, Object?>{},
  'capabilities': <Object?>[],
  'position': <String, Object?>{'x': 10, 'y': 20, 'width': 160, 'height': 56, 'source': 'auto'},
  'errors': errors,
  'lines': null,
  'unreachable': false,
};

/// A graph as the wire answers it — with a kind of node and of edge this build does not know.
Map<String, Object?> aWireGraph() => <String, Object?>{
  'nodes': <Object?>[
    _wireNode(r'$trigger', 'trigger'),
    _wireNode(
      'review',
      'session',
      name: 'review',
      group: 'loop',
      errors: <Object?>[
        <String, Object?>{
          'path': 'steps.review',
          'line': 3,
          'column': 1,
          'messageKey': 'k',
          'params': <String, Object?>{},
        },
      ],
    ),
    _wireNode('later', 'teleport', name: 'later'),
  ],
  'edges': <Object?>[
    <String, Object?>{
      'id': 'a',
      'from': r'$trigger',
      'to': 'review',
      'kind': 'else',
      'branch': null,
      'condition': null,
      'maxVisits': 2,
      'reason': null,
      'points': <Object?>[
        <String, Object?>{'x': 1, 'y': 2},
        <String, Object?>{'x': 3, 'y': 4},
      ],
    },
    <String, Object?>{
      'id': 'b',
      'from': 'review',
      'to': 'later',
      'kind': 'sideways',
      'branch': 0,
      'condition': 'a = b',
      'maxVisits': null,
      'reason': null,
      'points': <Object?>[],
    },
  ],
  'groups': <Object?>[
    <String, Object?>{
      'id': 'loop',
      'children': <Object?>['review'],
      'collapsed': true,
    },
  ],
  'width': 300,
  'height': 200,
  'layoutDegraded': false,
  'collapsed': false,
};

/// `GET /workflow-runs/:id/graph` as the wire answers it.
Map<String, Object?> aWireRunGraph() => <String, Object?>{
  'runId': 'run-1',
  'workflowId': 'wf-1',
  'version': 3,
  'versions': <Object?>[2, 3],
  'imported': false,
  'graph': aWireGraph(),
  'states': <Object?>[
    <String, Object?>{
      'node': 'review',
      'state': 'waiting',
      'visits': 2,
      'current': true,
      'seqs': <Object?>[4, 6],
    },
    <String, Object?>{
      'node': 'later',
      'state': 'dreaming',
      'visits': 0,
      'current': false,
      'seqs': <Object?>[],
    },
  ],
  'edges': <Object?>[
    <String, Object?>{'edge': 'a', 'count': 2},
  ],
  'items': <Object?>[
    <String, Object?>{'loop': 'loop', 'index': 0, 'label': 'part A', 'status': 'done'},
  ],
  'item': 0,
  'current': 'review',
  'errors': <Object?>[
    <String, Object?>{
      'seq': 6,
      'node': 'review',
      'item': 0,
      'remediations': <Object?>['retry'],
    },
  ],
};
