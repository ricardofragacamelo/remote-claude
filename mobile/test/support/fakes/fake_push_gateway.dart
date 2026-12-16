/// A notification transport a test drives.
library;

import 'dart:async';

import 'package:remote_claude/core/notifications/push_gateway.dart';

/// Answers what the test set, and records what it was asked to do.
class FakePushGateway implements PushGateway {
  final StreamController<String> _tokens = StreamController<String>.broadcast();
  final StreamController<PushArrival> _arrivals = StreamController<PushArrival>.broadcast();
  final StreamController<PushArrival> _openings = StreamController<PushArrival>.broadcast();
  final StreamController<String> _approvals = StreamController<String>.broadcast();
  final StreamController<String> _tests = StreamController<String>.broadcast();
  final StreamController<String> _decisions = StreamController<String>.broadcast();
  final StreamController<String> _runs = StreamController<String>.broadcast();

  /// What [permission] answers.
  PushPermission current = PushPermission.notAsked;

  /// What [request] answers, and moves [current] to.
  PushPermission answersRequest = PushPermission.granted;

  /// What [token] answers.
  String? currentToken = 'token-abcdef';

  /// The prompt left on screen: [request] waits for it, and the permission is still not asked.
  Completer<void>? prompt;

  /// How many times the operating system was actually asked.
  int requests = 0;

  /// The tags that were withdrawn, in order.
  final List<String> withdrawn = <String>[];

  /// How many times the settings screen was opened.
  int settingsOpened = 0;

  /// The sessions said to be on screen, in order — `null` for none.
  final List<String?> shown = <String?>[];

  @override
  Future<PushPermission> permission() async => current;

  @override
  Future<PushPermission> request() async {
    requests += 1;
    await prompt?.future;
    current = answersRequest;
    return current;
  }

  @override
  Future<String?> token() async => currentToken;

  @override
  Stream<String> get tokens => _tokens.stream;

  @override
  Stream<PushArrival> get arrivals => _arrivals.stream;

  @override
  Stream<PushArrival> get openings => _openings.stream;

  @override
  Stream<String> get deviceApprovals => _approvals.stream;

  @override
  Stream<String> get testPushes => _tests.stream;

  @override
  Stream<String> get decisionOpenings => _decisions.stream;

  @override
  Stream<String> get workflowRunOpenings => _runs.stream;

  @override
  Future<void> withdraw(String requestId) async => withdrawn.add(requestId);

  @override
  Future<void> openSettings() async => settingsOpened += 1;

  @override
  Future<void> showingSession(String? sessionId) async => shown.add(sessionId);

  /// Hands over a rotated token.
  void rotate(String token) => _tokens.add(token);

  /// Delivers a notification.
  void deliver(PushArrival arrival) => _arrivals.add(arrival);

  /// Delivers a tap.
  void open(PushArrival arrival) => _openings.add(arrival);

  /// A push saying [deviceId] was just approved.
  void approve(String deviceId) => _approvals.add(deviceId);

  /// A test notification from the devices screen, for [deviceId].
  void test(String deviceId) => _tests.add(deviceId);

  /// A tap on the notification of the decision [decisionId].
  void openDecision(String decisionId) => _decisions.add(decisionId);

  /// A tap on the notification of a notice of the run [runId] (plan 32, B-43).
  void openWorkflowRun(String runId) => _runs.add(runId);

  /// Closes every stream.
  Future<void> dispose() async {
    await _tokens.close();
    await _arrivals.close();
    await _openings.close();
    await _approvals.close();
    await _tests.close();
    await _decisions.close();
    await _runs.close();
  }
}

/// One arrival, with everything but what the test cares about filled in.
PushArrival anArrival({
  String sessionId = 'session-1',
  String requestId = 'request-1',
  bool isWithdrawal = false,
}) => PushArrival(
  sessionId: sessionId,
  requestId: requestId,
  expiresAt: DateTime.utc(2026, 9, 20, 12),
  isWithdrawal: isWithdrawal,
);
