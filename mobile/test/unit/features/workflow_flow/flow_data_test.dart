/// The routes the flow reads, and what the app keeps of them (plan 36, B-27, S-133): the graph of a
/// run with its states, and the graph of a workflow's active — or latest — version (S-146).
library;

import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/features/workflow_flow/data/datasources/flow_api_data_source.dart';
import 'package:remote_claude/features/workflow_flow/data/mappers/flow_graph_mapper.dart';
import 'package:remote_claude/features/workflow_flow/data/repositories/run_graph_repository_impl.dart';
import 'package:remote_claude/features/workflow_flow/domain/entities/flow_graph.dart';
import 'package:remote_claude/features/workflow_flow/domain/entities/run_flow.dart';

import '../../../support/builders/flow.dart';
import '../../../support/builders/workflow_wire.dart';
import '../../../support/fakes/http_client.dart';

Map<String, Object?> _versionWith(int number, Map<String, Object?>? graph) => <String, Object?>{
  ...aWireVersion(number: number),
  'graph': ?graph,
};

void main() {
  group('the mapper', () {
    test('reads the run on its flow: nodes, edges, positions and states — S-133', () {
      final RunFlow flow = runFlowFrom(aWireRunGraph())!;

      expect(flow.runId, 'run-1');
      expect(flow.workflowId, 'wf-1');
      expect(flow.version, 3);
      expect(flow.graph.width, 300);
      expect(flow.graph.height, 200);
      final FlowNode review = flow.graph.node('review')!;
      expect(review.box, const FlowBox(x: 10, y: 20, width: 160, height: 56));
      expect(review.kind, NodeKind.session);
      expect(review.group, 'loop');
      expect(review.errors, 1);
      expect(
        flow.graph.groups.single,
        const FlowGroup(id: 'loop', children: <String>['review'], collapsed: true),
      );
      final FlowEdge edge = flow.graph.edges.first;
      expect(edge.kind, EdgeKind.otherwise);
      expect(edge.maxVisits, 2);
      expect(edge.points, const <FlowPoint>[FlowPoint(1, 2), FlowPoint(3, 4)]);
      expect(
        flow.stateOf('review'),
        const NodeRun(
          node: 'review',
          state: NodeState.waiting,
          visits: 2,
          current: true,
          seqs: <int>[4, 6],
        ),
      );
      expect(flow.walked, <String, int>{'a': 2});
      expect(
        flow.items.single,
        const FlowItem(loop: 'loop', index: 0, label: 'part A', status: 'done'),
      );
      expect(flow.item, 0);
      expect(flow.current, 'review');
      expect(
        flow.errors.single,
        const FlowError(seq: 6, node: 'review', item: 0, remediations: <String>['retry']),
      );
      expect(flow.imported, isFalse);
    });

    test('a kind, an edge or a state this build does not know is drawn plainly, never dropped', () {
      final RunFlow flow = runFlowFrom(aWireRunGraph())!;
      expect(flow.graph.node('later')!.kind, NodeKind.step);
      expect(flow.graph.edges.last.kind, EdgeKind.next);
      expect(flow.graph.edges.last.condition, 'a = b');
      expect(flow.stateOf('later')!.state, NodeState.notRun);
      expect(flow.graph.node(r'$trigger')!.name, isEmpty);
    });

    test('a body that is not the shape reads as nothing', () {
      expect(runFlowFrom('nope'), isNull);
      expect(runFlowFrom(<String, Object?>{'runId': 1}), isNull);
      expect(versionToDrawFrom(<String, Object?>{'id': 'x'}), isNull);
      expect(versionGraphFrom(<Object?>[]), isNull);
    });
  });

  group('the routes', () {
    late ScriptedHttp http;

    setUp(() => http = ScriptedHttp());
    tearDown(() => http.dispose());

    RunGraphRepositoryImpl repository() =>
        RunGraphRepositoryImpl(HttpFlowApiDataSource(http.client));

    test('reads a run by its route, and a batch of it by the query — S-133, S-141', () async {
      http.adapter.body = jsonEncode(aWireRunGraph());

      final RunFlow flow = await repository().runGraph('run 1');
      expect(http.adapter.requests.last.uri.path, '/workflow-runs/run%201/graph');
      expect(http.adapter.requests.last.uri.queryParameters, isEmpty);
      expect(flow.graph.nodes, hasLength(3));

      await repository().runGraph('run-1', item: 2);
      expect(http.adapter.requests.last.uri.queryParameters, <String, String>{'item': '2'});
    });

    test('an answer this build cannot read is an unexpected failure', () async {
      http.adapter.body = jsonEncode(<String, Object?>{'runId': 'run-1'});
      await expectLater(repository().runGraph('run-1'), throwsA(isA<UnexpectedFailure>()));
    });

    test('a refusal is the server\'s own', () async {
      http.adapter
        ..status = 404
        ..body = jsonEncode(<String, Object?>{
          'error': <String, Object?>{
            'code': 'WORKFLOW_RUN_NOT_FOUND',
            'messageKey': 'workflow.error.runNotFound',
            'traceId': 't',
          },
        });
      await expectLater(
        repository().runGraph('run-1'),
        throwsA(
          isA<ServerFailure>().having(
            (ServerFailure f) => f.code,
            'code',
            'WORKFLOW_RUN_NOT_FOUND',
          ),
        ),
      );
    });

    test('a workflow with no active version draws its latest, from the one read — S-146', () async {
      http.adapter.body = jsonEncode(<String, Object?>{
        ...aWireDetail(active: null, latest: 2),
        'latest': _versionWith(2, aWireGraph()),
      });

      final FlowGraph? graph = await repository().workflowGraph('wf 1');
      expect(http.adapter.requests.single.uri.path, '/workflows/wf%201');
      expect(graph!.nodes, hasLength(3));
    });

    test('the active version, when it is the latest, is the latest\'s graph', () async {
      http.adapter.body = jsonEncode(<String, Object?>{
        ...aWireDetail(active: anActivation(2), latest: 2),
        'latest': _versionWith(2, null),
      });
      expect(await repository().workflowGraph('wf-1'), isNull);
      expect(http.adapter.requests, hasLength(1));
    });

    test('an active version older than the latest is read by its own route — S-146', () async {
      http.adapter.bodyByPath['/workflows/wf-1'] = jsonEncode(<String, Object?>{
        ...aWireDetail(active: anActivation(1), latest: 3),
        'latest': _versionWith(3, null),
      });
      http.adapter.bodyByPath['/workflows/wf-1/versions/1'] = jsonEncode(
        _versionWith(1, aWireGraph()),
      );

      final FlowGraph? graph = await repository().workflowGraph('wf-1');
      expect(http.adapter.requests.last.uri.path, '/workflows/wf-1/versions/1');
      expect(graph!.width, 300);
    });

    test('a version body this build cannot read is an unexpected failure', () async {
      http.adapter.bodyByPath['/workflows/wf-1'] = jsonEncode(
        aWireDetail(active: anActivation(1), latest: 3),
      );
      http.adapter.bodyByPath['/workflows/wf-1/versions/1'] = '[]';
      await expectLater(repository().workflowGraph('wf-1'), throwsA(isA<UnexpectedFailure>()));
    });
  });

  group('the entities', () {
    test('a closed group hides what is inside it, at any depth, and every edge to it', () {
      final FlowGraph open = aFlowGraph().visible;
      expect(open.nodes.map((FlowNode node) => node.id), contains('fix'));
      // The loose edge points at no node: never drawn into the void.
      expect(open.edges.map((FlowEdge edge) => edge.id), isNot(contains('e-loose')));

      final FlowGraph closed = aFlowGraph(collapsed: true).visible;
      expect(closed.nodes.map((FlowNode node) => node.id), isNot(contains('fix')));
      expect(closed.nodes.map((FlowNode node) => node.id), contains('batches'));
      expect(closed.edges.map((FlowEdge edge) => edge.id), isNot(contains('e-loop')));
      expect(closed.childrenOf('batches'), 2);
      expect(closed.childrenOf('nowhere'), 0);

      const FlowGraph nested = FlowGraph(
        width: 10,
        height: 10,
        nodes: <FlowNode>[
          FlowNode(
            id: 'outer',
            name: 'outer',
            kind: NodeKind.group,
            box: FlowBox(x: 0, y: 0, width: 1, height: 1),
          ),
          FlowNode(
            id: 'inner',
            name: 'inner',
            kind: NodeKind.group,
            group: 'outer',
            box: FlowBox(x: 0, y: 0, width: 1, height: 1),
          ),
          FlowNode(
            id: 'deep',
            name: 'deep',
            kind: NodeKind.step,
            group: 'inner',
            box: FlowBox(x: 0, y: 0, width: 1, height: 1),
          ),
        ],
        edges: <FlowEdge>[],
        groups: <FlowGroup>[
          FlowGroup(id: 'outer', children: <String>['inner'], collapsed: true),
          FlowGroup(id: 'inner', children: <String>['deep']),
        ],
      );
      expect(nested.visible.nodes.map((FlowNode node) => node.id), <String>['outer']);
      expect(nested.node('none'), isNull);
    });

    test('the errors of a node are of the batch drawn; a state never said is none', () {
      final RunFlow flow = aRunFlow(
        errors: const <FlowError>[
          FlowError(seq: 5, node: 'fix', item: 1),
          FlowError(seq: 4, node: 'fix', item: 0),
          FlowError(seq: 9, node: 'fix'),
        ],
      );
      expect(flow.errorsOf('fix').map((FlowError error) => error.seq), <int>[5, 9]);
      expect(aRunFlow(item: null, errors: flow.errors).errorsOf('fix'), hasLength(3));
      expect(flow.stateOf('ghost'), isNull);
      expect(nodeKindNamed('group'), NodeKind.group);
      expect(edgeKindNamed('loopBack'), EdgeKind.loopBack);
      expect(nodeStateNamed('skipped'), NodeState.skipped);
      expect(aRunFlow(), aRunFlow());
      // What a screen opened with no node draws in relief (B-29): the error first, else where it is.
      expect(flow.relief, 'fix');
      expect(
        aRunFlow(errors: const <FlowError>[]).relief,
        aRunFlow(errors: const <FlowError>[]).current,
      );
      expect(aFlowGraph().edges, aFlowGraph().edges);
      expect(aFlowGraph().edges.first, isNot(aFlowGraph().edges.last));
    });
  });
}
