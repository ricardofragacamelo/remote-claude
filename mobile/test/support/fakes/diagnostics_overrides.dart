/// The world a test of the diagnostics screens runs in: the fakes behind the feature's doors, the
/// socket's status and somebody signed in (plan 18, F4).
library;

import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:remote_claude/core/config/app_config.dart';
import 'package:remote_claude/core/config/app_config_provider.dart';
import 'package:remote_claude/core/logging/app_logger.dart';
import 'package:remote_claude/core/logging/log_context.dart';
import 'package:remote_claude/core/logging/logger_provider.dart';
import 'package:remote_claude/core/network/trace.dart';
import 'package:remote_claude/core/network/trace_provider.dart';
import 'package:remote_claude/core/network/ws_client.dart';
import 'package:remote_claude/core/network/ws_client_provider.dart';
import 'package:remote_claude/features/auth/auth.dart';
import 'package:remote_claude/features/diagnostics/diagnostics_providers.dart';
import 'package:remote_claude/features/session/session_providers.dart';

import 'fake_credentials.dart';
import 'fake_diagnostics.dart';
import 'fake_frame_socket.dart';
import 'fake_session_repository.dart';
import 'recording_writer.dart';

/// Somebody signed in, or nobody.
class StubAuth extends AuthController {
  StubAuth(this._session);

  final AuthSession? _session;

  @override
  Future<AuthSession?> build() async => _session;

  /// Another person, or nobody.
  void become(AuthSession? session) => state = AsyncValue<AuthSession?>.data(session);
}

/// A session of [userId].
AuthSession signedInAs(String userId) => AuthSession(
  accessToken: 'token',
  refreshToken: null,
  userId: userId,
  issuedAt: DateTime.utc(2026, 11, 28),
  expiresAt: DateTime.utc(2026, 11, 28, 1),
);

/// Every fake of the feature, and the socket's status, in one place.
class DiagnosticsWorld {
  DiagnosticsWorld() {
    logger = AppLogger(
      context: const LogContext(appVersion: '0.0.1', platform: 'android'),
      writer: recorder.writer,
    );
  }

  final FakeLogsRepository logs = FakeLogsRepository();
  final FakeLogFollowRepository follows = FakeLogFollowRepository();
  final FakeHealthRepository health = FakeHealthRepository();
  final FakeSharer sharer = FakeSharer();
  final StreamController<ConnectionStatus> connection =
      StreamController<ConnectionStatus>.broadcast();
  final RecordingWriter recorder = RecordingWriter();
  late final AppLogger logger;

  /// The status the socket starts at, for whoever subscribes.
  ConnectionStatus status = ConnectionStatus.ready;

  /// The overrides, with [session] signed in.
  List<Override> overrides({AuthSession? session}) => <Override>[
    logsRepositoryProvider.overrideWithValue(logs),
    logFollowRepositoryProvider.overrideWithValue(follows),
    healthRepositoryProvider.overrideWithValue(health),
    sharerProvider.overrideWithValue(sharer),
    appLoggerProvider.overrideWithValue(logger),
    connectionStatusProvider.overrideWith(
      (Ref ref) => Stream<ConnectionStatus>.multi((MultiStreamController<ConnectionStatus> c) {
        c.add(status);
        final StreamSubscription<ConnectionStatus> s = connection.stream.listen(c.add);
        c.onCancel = s.cancel;
      }),
    ),
    authControllerProvider.overrideWith(() => StubAuth(session ?? signedInAs('op-1'))),
  ];

  /// The session feature's round trip, behind the health's ping.
  final FakeSessionRepository sessions = FakeSessionRepository();

  /// The socket — opened only by a test that wants it: what "This phone" reads of it.
  late final WsClient socket = WsClient(
    url: Uri.parse('ws://localhost/ws'),
    credentials: FakeCredentials(),
    logger: logger,
    appVersion: '0.0.2',
    connect: (Uri _) => wire = FakeFrameSocket(),
  );

  /// The last connection [socket] opened.
  FakeFrameSocket? wire;

  /// Everything a screen of the feature reads, besides [overrides].
  List<Override> screenOverrides({AuthSession? session}) => <Override>[
    ...overrides(session: session),
    sessionRepositoryProvider.overrideWithValue(sessions),
    traceIdsProvider.overrideWithValue(TraceIds()),
    wsClientProvider.overrideWithValue(socket),
    appConfigProvider.overrideWithValue(
      const AppConfig(
        apiBaseUrl: 'http://localhost:3000',
        wsUrl: 'ws://localhost:3000/ws',
        oidcIssuer: 'http://localhost:8180/realms/remote-claude',
        oidcClientId: 'remote-claude-mobile',
        oidcScopes: 'openid',
        oidcRedirectUrl: 'com.remoteclaude://callback',
        appVersion: '0.0.2',
      ),
    ),
  ];

  /// Moves the socket to [next].
  void move(ConnectionStatus next) {
    status = next;
    connection.add(next);
  }

  Future<void> dispose() async {
    await sessions.dispose();
    await socket.dispose();
    await follows.dispose();
    await connection.close();
    await logger.dispose();
  }
}
