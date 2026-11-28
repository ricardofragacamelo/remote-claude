/// The limits a `connection.ready` announced, read for "This phone" (plan 18, S-155).
library;

import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/core/navigation/routes.dart';
import 'package:remote_claude/core/network/connection_stats.dart';

void main() {
  test('every limit an integer is the limits; anything else is none', () {
    expect(
      limitsFrom(<String, Object?>{
        'maxFrameBytes': 1,
        'maxFramesPerSecond': 2,
        'maxAttachedSessions': 3,
        'replayBufferSize': 4,
      }),
      const ConnectionLimits(
        maxFrameBytes: 1,
        maxFramesPerSecond: 2,
        maxAttachedSessions: 3,
        replayBufferSize: 4,
      ),
    );
    expect(limitsFrom(<String, Object?>{'maxFrameBytes': '1'}), isNull);
    expect(limitsFrom(null), isNull);
    expect(const ConnectionStats().props, hasLength(6));
  });

  test('the addresses of the logs and of a chain carry the trace in the query', () {
    expect(logsRouteForTrace('a b'), '/logs?traceId=a+b');
    expect(logsTraceRouteFor('t/1'), '/logs/trace?traceId=t%2F1');
  });
}
