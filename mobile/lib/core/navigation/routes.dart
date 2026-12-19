/// Every address in the app, spelled once.
///
/// In `core/` rather than in `app/`, and that is not tidiness: a notification opens a deep link
/// from inside a feature, and a feature that reached into `app/` for the path would close a
/// cycle — `app` builds the router from the features, and the feature would import `app` back.
/// The generator does not enjoy that cycle, and neither does anybody reading it.
library;

import 'package:remote_claude/core/conversation/conversation_key.dart';

/// Where the app goes when nobody said otherwise: the folders home (plan 10, D-27).
const String sessionRoute = '/';

/// The round trip of the walking skeleton, reachable from the diagnostics (plan 10, D-27).
const String pingRoute = '/ping';

/// One folder: a new session, the sessions open in it, and its history (plan 10, F8).
const String folderRoute = '/folder';

/// The screen of [workspacePath]. The folder is a query parameter, for the reason the history's is.
String folderRouteFor(String workspacePath) => Uri(
  path: folderRoute,
  queryParameters: <String, String>{workspacePathParameter: workspacePath},
).toString();

/// One level of a folder, in the picker that opens one (plan 10, F7).
const String folderBrowseRoute = '/workspaces/browse';

/// The query parameter that names the folder being browsed.
const String browsePathParameter = 'path';

/// The listing of [path] in the picker.
String folderBrowseRouteFor(String path) => Uri(
  path: folderBrowseRoute,
  queryParameters: <String, String>{browsePathParameter: path},
).toString();

/// Where an unauthenticated visitor is sent.
const String signInRoute = '/sign-in';

/// Through which address the phone talks to the server — reachable with or without a login, and
/// where the app opens when it has no address at all (plan 10, B-29, D-17).
const String connectionRoute = '/connection';

/// The roots a folder can be opened from — the first level of the picker (plan 10, F7).
const String workspacesRoute = '/workspaces';

/// What the user authorised in advance, and where it is taken back — a screen of its own, as on the
/// web ([D-04](../../../../docs/plans/03-rules-and-audit/decisions.md#d-04--onde-a-revogação-mora)).
const String rulesRoute = '/rules';

/// The email of the person — the state of the mail, their address and the test — and the webhooks
/// their workflows may call: the app has no settings screen, so they live here (plan 37, B-17).
const String mailRoute = '/mail';

/// What a person looks at, and switches `debug` on from, when something is not working.
const String diagnosticsRoute = '/diagnostics';

/// "Logs and diagnostics": the health of the installation, for everybody signed in (plan 18, D-08,
/// D-19).
const String healthRoute = '/health';

/// The backend's own log, beside the health — an operator's only (plan 18, D-18). The filter of the
/// view travels in the query.
const String logsRoute = '/logs';

/// The chain of one trace, full screen, above the logs (plan 18, B-40).
const String logsTraceRoute = '/logs/trace';

/// The query parameter that names a trace — on the logs, a filter; on the chain, the chain.
const String traceIdParameter = 'traceId';

/// The logs, filtered by [traceId] — what "see in the logs" of an error opens (plan 18, S-142).
String logsRouteForTrace(String traceId) =>
    Uri(path: logsRoute, queryParameters: <String, String>{traceIdParameter: traceId}).toString();

/// The chain of [traceId].
String logsTraceRouteFor(String traceId) => Uri(
  path: logsTraceRoute,
  queryParameters: <String, String>{traceIdParameter: traceId},
).toString();

/// The engine's own screen — neutral (plan 28, D-15): what it shows is registered by `app/engines/registration.dart`,
/// the one file of the app that may import `engines/`.
const String agentRoute = '/agent';

/// A new conversation in one folder, before it is a session — the draft (plan 10, D-05).
const String draftRoute = '/draft';

/// The draft of [workspacePath]. The folder is a query parameter, for the reason the history's is.
String draftRouteFor(String workspacePath) => Uri(
  path: draftRoute,
  queryParameters: <String, String>{workspacePathParameter: workspacePath},
).toString();

/// The address of one session.
///
/// Built rather than written out at each call site: it is the target of a deep link, and a link
/// spelled two ways is a link that works from one of them.
///
/// With [request], the conversation opens scrolled to the card of that question — where "open the
/// session" from a notification's screen lands (plan 10, B-22).
String sessionRouteFor(String sessionId, {String? request}) => request == null
    ? '/sessions/$sessionId'
    : Uri(
        path: '/sessions/$sessionId',
        queryParameters: <String, String>{requestParameter: request},
      ).toString();

/// The query parameter that names the question a session screen opens on.
const String requestParameter = 'request';

/// The address of one permission request, which is what a notification opens.
///
/// The screen it lands on revalidates against the server. The notification may have waited in the
/// tray while the request expired or somebody else answered it, so nothing there is rendered from
/// the payload (docs/architecture/mobile/03-state-and-data.md).
String permissionRouteFor(String sessionId, String requestId) =>
    '${sessionRouteFor(sessionId)}/permissions/$requestId';

/// The decision box (plan 31, B-17): everything that waits for the person.
const String decisionsRoute = '/decisions';

/// One decision by its link — what the push of a decision opens (plan 31, B-19).
String decisionRouteFor(String decisionId) => '$decisionsRoute/${Uri.encodeComponent(decisionId)}';

/// The workflows of the person (plan 32, B-41).
const String workflowsRoute = '/workflows';

/// "Run a model": the models of the product and the form of one (plan 34, B-34).
const String workflowTemplatesRoute = '/workflows/models';

/// The runs of the workflows, the active ones first (plan 32, B-42).
const String workflowRunsRoute = '/workflows/runs';

/// One run — what a session it opened links to, and what the push of a run opens (plan 32, B-43).
/// Nested under the runs, so "back" lands on them.
String workflowRunRouteFor(String runId) => '$workflowRunsRoute/${Uri.encodeComponent(runId)}';

/// The flow of one run (plan 36, B-29), under the run so "back" lands on it — with [node] drawn in
/// relief, when a push or a decision led to one.
String workflowRunFlowRouteFor(String runId, {String? node}) => Uri(
  path: '${workflowRunRouteFor(runId)}/flow',
  queryParameters: node == null ? null : <String, String>{workflowFlowNodeParameter: node},
).toString();

/// The query parameter naming the node a run's flow draws in relief.
const String workflowFlowNodeParameter = 'node';

/// The flow of one workflow — its active version, or the latest — without a run (plan 36, B-30).
String workflowFlowRouteFor(String workflowId) =>
    '$workflowsRoute/${Uri.encodeComponent(workflowId)}/flow';

/// A run by hand of one workflow, from its active version (plan 32, B-42).
String workflowStartRouteFor(String workflowId) =>
    '$workflowsRoute/${Uri.encodeComponent(workflowId)}/run';

/// The conversations of the engine's store, one workspace at a time — the second level of the
/// history ([04 · D-03](../../../../docs/plans/04-transcript-and-resume/decisions.md#d-03--a-forma-da-lista)).
const String historyRoute = '/history';

/// The query parameter that names the workspace of a history screen.
const String workspacePathParameter = 'workspacePath';

/// The conversations of one workspace.
///
/// The workspace is a query parameter rather than a path segment: it is an absolute path, and its
/// slashes would be segments of the address.
String historyRouteFor(String workspacePath) => Uri(
  path: historyRoute,
  queryParameters: <String, String>{workspacePathParameter: workspacePath},
).toString();

/// One conversation of the history, read-only, with the workspace it ran in — which is where a
/// resume of it has to run too. The engine is a segment of the address beside the id: an id alone is
/// not a conversation (plan 28, B-13).
String conversationRouteFor(ConversationKey conversation, String workspacePath) => Uri(
  path:
      '$historyRoute/${Uri.encodeComponent(conversation.engine)}/'
      '${Uri.encodeComponent(conversation.id)}',
  queryParameters: <String, String>{workspacePathParameter: workspacePath},
).toString();

/// One file of an open folder, in the viewer (plan 25, B-14). Stacked over the screen it opened
/// from: "back" returns to it as it was.
const String fileViewerRoute = '/files/view';

/// The query parameter that names the open folder of the viewer.
const String viewerFolderParameter = 'folder';

/// The query parameter that names the file, relative to the folder.
const String viewerPathParameter = 'path';

/// The query parameter that names the session the viewer was opened from, if any — whose waiting
/// questions the viewer says (D-11).
const String viewerSessionParameter = 'session';

/// The query parameter that names the line a file-path-like mention of a message pointed at (plan
/// 26, B-10) — absent, the viewer opens at the top as it always did.
const String viewerLineParameter = 'line';

/// The viewer of [path] in [folder] — both in the query, as every folder of this app travels, so a
/// proxy that normalises `%2F` cannot change them (S-49).
String viewerRouteFor(String folder, String path, {String? sessionId, int? line}) => Uri(
  path: fileViewerRoute,
  queryParameters: <String, String>{
    viewerFolderParameter: folder,
    viewerPathParameter: path,
    viewerSessionParameter: ?sessionId,
    if (line != null) viewerLineParameter: '$line',
  },
).toString();

/// The trail of a live session's calls of one kind — the tool card's own "Trail" link, and reachable
/// nowhere else: no filter form, no entry in a menu (plan 26, B-32, D-11).
const String auditTrailRoute = '/audit';

/// The query parameter that names the session of a trail screen.
const String auditTrailSessionParameter = 'session';

/// The query parameter that names the kind of call a trail screen is scoped to.
const String auditTrailKindParameter = 'kind';

/// The trail of [kind]'s calls in [sessionId].
String auditTrailRouteFor(String sessionId, String kind) => Uri(
  path: auditTrailRoute,
  queryParameters: <String, String>{
    auditTrailSessionParameter: sessionId,
    auditTrailKindParameter: kind,
  },
).toString();
