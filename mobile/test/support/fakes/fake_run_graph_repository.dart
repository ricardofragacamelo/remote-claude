/// A flow repository a test drives (plan 36, F5): what each read answers, what it was asked, and
/// reads held open while a test looks at what is on its way.
library;

import 'dart:async';

import 'package:remote_claude/features/workflow_flow/domain/entities/flow_graph.dart';
import 'package:remote_claude/features/workflow_flow/domain/entities/run_flow.dart';
import 'package:remote_claude/features/workflow_flow/domain/repositories/run_graph_repository.dart';

import '../builders/flow.dart';

class FakeRunGraphRepository implements RunGraphRepository {
  /// What a read of a run answers — by batch first, when one is asked.
  RunFlow flow = aRunFlow();
  final Map<int, RunFlow> byItem = <int, RunFlow>{};

  /// What the graph of a workflow answers.
  FlowGraph? workflow = aFlowGraph();

  /// What every read throws, while set.
  Object? failure;

  /// Holds every read open until the test completes it.
  bool hold = false;
  final List<Completer<RunFlow>> held = <Completer<RunFlow>>[];

  /// Every read, in words: `run-1`, `run-1 item 0`, `workflow wf-1`.
  final List<String> reads = <String>[];

  @override
  Future<RunFlow> runGraph(String runId, {int? item}) async {
    reads.add(item == null ? runId : '$runId item $item');
    if (hold) {
      final Completer<RunFlow> answer = Completer<RunFlow>();
      held.add(answer);
      return answer.future;
    }
    final Object? thrown = failure;
    if (thrown != null) {
      throw thrown;
    }
    return byItem[item] ?? flow;
  }

  @override
  Future<FlowGraph?> workflowGraph(String workflowId) async {
    reads.add('workflow $workflowId');
    final Object? thrown = failure;
    if (thrown != null) {
      throw thrown;
    }
    return workflow;
  }
}
