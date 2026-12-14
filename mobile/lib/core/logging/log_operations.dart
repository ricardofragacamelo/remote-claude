/// The `op` of every I/O edge this app has.
///
/// `op` is what makes a log searchable: `op=ws.connection` answers "what happened to the socket"
/// without anybody having to guess how the message was worded that day.
library;

/// Named operations. Every boundary crossing uses one of these.
abstract final class LogOp {
  /// Leaving the app over HTTP.
  static const String httpRequest = 'http.request';

  /// Coming back over HTTP.
  static const String httpResponse = 'http.response';

  /// A frame arriving on the socket.
  static const String wsInbound = 'ws.inbound';

  /// A frame leaving on the socket.
  static const String wsOutbound = 'ws.outbound';

  /// The socket's own state: attempts, close codes, backoff.
  static const String wsConnection = 'ws.connection';

  /// Sign-in, sign-out and renewal. Never the credential itself.
  static const String authToken = 'auth.token';

  /// Registering this installation, and the approval state the backend answered with.
  ///
  /// `info`, like sign-in and sign-out, because it is the same kind of fact: something changed
  /// about what this installation is allowed to do
  /// (docs/architecture/mobile/07-auth.md#logging).
  static const String deviceRegistered = 'device.register';

  /// A permission rule taken back from this phone.
  ///
  /// `info`, like a device registration: it changes what may run on the user's machine without
  /// anybody being asked. The HTTP edge beneath it is logged in `debug` as every edge is.
  static const String permissionRuleRevoked = 'permission.rule.revoke';

  /// A notification reaching this installation, shown or silent.
  ///
  /// `debug`, like every other inbound edge: it is I/O, and it is the first thing anybody asks
  /// about when an approval did not arrive (docs/architecture/mobile/05-logging.md).
  static const String pushReceived = 'push.received';

  /// The user tapping a notification, which is what opens the deep link.
  ///
  /// `info` rather than `debug`: it is an intent of the user, and it is the start of the trail
  /// that ends in somebody authorising a command to run on their machine.
  static const String pushOpened = 'push.opened';

  /// The transport minting a token for this installation, including every rotation.
  ///
  /// Only the last six characters of the token are ever written — see [pushTokenTail].
  static const String pushToken = 'push.token';

  /// Asking the device's own lock — biometrics or PIN — before an approval, and what it answered.
  ///
  /// `debug` for the round trip, like every edge, and `warn` when the prompt could not even be
  /// shown: an approval that silently cannot happen is the failure somebody will ask about.
  static const String deviceLock = 'device.lock';

  /// A transition of the Flutter application lifecycle.
  ///
  /// Specific to mobile, and it matters more than it looks: half of the socket and push bugs are
  /// explained by the lifecycle transition immediately before them.
  static const String lifecycleChanged = 'lifecycle.changed';

  /// The live sessions of a folder were read, and what in them this build could not name
  /// (plan 10, S-154).
  static const String sessionList = 'session.list';

  /// Following a conversation of the history over the socket: the follow and unfollow sent, and
  /// what each frame of a subscription carried — ids, counts and states, never what an entry says
  /// (plan 22, B-24). The same `op` the backend logs the subscription with.
  static const String transcriptFollow = 'transcript.follow';

  /// The system's "save as" of a download, over the app's own channel: the name and the type
  /// asked, and what the person did with the dialog — never the file (plan 25, B-26).
  static const String filesSave = 'files.save';

  /// Following the backend's log over the socket: the follow and unfollow sent, and what each frame
  /// carried — ids, counts and states, never what a line says (plan 18, B-37, R-02).
  static const String diagnosticsLogFollow = 'diag.logs.follow';

  /// The decision box's follow, and its reads (plan 31, B-16).
  static const String decisionFollow = 'decision.follow';

  /// The watch of the runs of the workflows: the watch and unwatch sent, the type and `seq` of each
  /// frame, a lost frame — ids and numbers, never what a step said (plan 32, B-40). The same `op`
  /// the backend logs the subscription with.
  static const String workflowWatch = 'workflow.watch';

  /// What the person did to a workflow or a run from the phone — turned it on or off, paused them
  /// all, ran one, a control or a remediation — and how it ended: ids and verbs, never inputs
  /// (plan 32, B-41, B-42).
  static const String workflowChange = 'workflow.change';

  /// A run shared from the phone (plan 33, B-25): the format, how it ended — never the file.
  static const String workflowRunShare = 'workflow.runShare';

  /// The flow of a run or a workflow (plan 36, B-27): each read of its graph and how it ended, each
  /// event that asked one, an answer dropped as stale, the connection it heard — ids, counts and
  /// codes, never a step's name or what it said.
  static const String workflowFlow = 'workflow.flow';

  /// The health of the installation read or checked again, and its rhythm — the status and how many
  /// items asked something, never their details (plan 18, B-43).
  static const String diagnosticsHealth = 'diagnostics.health';

  /// The system's share sheet: what was handed to it — a name and a type, never the content (plan
  /// 18, B-40, B-45).
  static const String diagnosticsShare = 'diagnostics.share';
}

/// How many trailing characters of a push token may be logged.
///
/// Six: enough to tell two registrations apart in a log, far too few to send a notification with.
/// A token is a credential for reaching somebody's phone, and it is on the redaction list of the
/// backend for exactly that reason (docs/architecture/shared/03-logging.md).
const int pushTokenTailLength = 6;

/// The last six characters of a push token, or `null` when there is none.
///
/// Never the whole value, not even truncated in the middle: this is the only shape of it that is
/// allowed to reach a log line (S-14).
String? pushTokenTail(String? token) {
  if (token == null || token.isEmpty) {
    return null;
  }

  return token.length <= pushTokenTailLength
      ? token
      : token.substring(token.length - pushTokenTailLength);
}
