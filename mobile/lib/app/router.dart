/// Routes, declared and addressable.
///
/// Not a convenience: a push notification has to open **one** screen, and that needs a named,
/// addressable route from day one. See docs/architecture/mobile/04-ui.md.
library;

import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:remote_claude/core/config/app_config_provider.dart';
import 'package:remote_claude/core/conversation/conversation_key.dart';
import 'package:remote_claude/core/navigation/deep_link_controller.dart';
import 'package:remote_claude/core/navigation/page_observer.dart';
import 'package:remote_claude/core/navigation/routes.dart';
import 'package:remote_claude/core/widgets/agent_screen.dart';
import 'package:remote_claude/features/audit/audit.dart';
import 'package:remote_claude/features/auth/auth.dart';
import 'package:remote_claude/features/connection/connection.dart';
import 'package:remote_claude/features/diagnostics/diagnostics.dart';
import 'package:remote_claude/features/files/files.dart';
import 'package:remote_claude/features/mail/mail.dart';
import 'package:remote_claude/features/decision/decision.dart';
import 'package:remote_claude/features/workflow/workflow.dart';
import 'package:remote_claude/features/workflow_flow/workflow_flow.dart';
import 'package:remote_claude/features/permission/permission.dart';
import 'package:remote_claude/features/session/session.dart';
import 'package:remote_claude/features/transcript/transcript.dart';
import 'package:remote_claude/features/workspace/workspace.dart';

/// Decides the destination of one navigation.
///
/// Extracted from the router so the rule can be tested without building a widget tree. While the
/// session is still being restored the answer is `null` — **stay put**: redirecting on an
/// undecided state flashes the sign-in screen at someone who is already signed in.
///
/// The address screen is never redirected away from — a wrong address must not lock anybody out of
/// the one screen that fixes it (S-108) —, and with no address at all it is where everything goes
/// (D-17).
String? redirectFor({
  required AsyncValue<AuthSession?> session,
  required String location,
  bool hasOrigin = true,
}) {
  if (location == connectionRoute) {
    return null;
  }

  if (!hasOrigin) {
    return connectionRoute;
  }

  if (session.isLoading) {
    return null;
  }

  final bool signedIn = session.value != null;

  if (!signedIn && location != signInRoute) {
    return signInRoute;
  }

  if (signedIn && location == signInRoute) {
    return sessionRoute;
  }

  return null;
}

/// A file of an open folder, stacked over the screen that opened it (plan 25, B-14) — the folder,
/// the file and the session it was opened from in the query, as every folder of the app travels.
GoRoute fileViewerPageRoute() => GoRoute(
  path: fileViewerRoute,
  name: 'file-viewer',
  builder: (BuildContext context, GoRouterState state) {
    final Map<String, String> query = state.uri.queryParameters;
    return FileViewerPage(
      folder: query[viewerFolderParameter] ?? '',
      path: query[viewerPathParameter] ?? '',
      sessionId: query[viewerSessionParameter],
      line: int.tryParse(query[viewerLineParameter] ?? ''),
    );
  },
);

/// The workflows (plan 32, F8): the list, the runs and one run under it — so "back" from a run a push
/// opened lands on the runs —, and a run by hand of one workflow.
GoRoute workflowPageRoute() => GoRoute(
  path: workflowsRoute,
  name: 'workflows',
  builder: (BuildContext context, GoRouterState state) => const WorkflowsPage(),
  routes: <RouteBase>[
    // The models, before the workflow id, so `models` is never read as one (plan 34, B-34).
    GoRoute(
      path: 'models',
      name: 'workflow-templates',
      builder: (BuildContext context, GoRouterState state) => const TemplatesPage(
        folderChoices: templateFolders,
        refreshFolders: refreshTemplateFolders,
      ),
    ),
    // The runs before the workflow id, so `runs` is never read as one.
    GoRoute(
      path: 'runs',
      name: 'workflow-runs',
      builder: (BuildContext context, GoRouterState state) => const WorkflowRunsPage(),
      routes: <RouteBase>[
        GoRoute(
          path: ':runId',
          name: 'workflow-run',
          builder: (BuildContext context, GoRouterState state) =>
              WorkflowRunPage(runId: state.pathParameters['runId'] ?? ''),
          routes: <RouteBase>[
            // Its flow, under it (plan 36, B-29).
            GoRoute(
              path: 'flow',
              name: 'workflow-run-flow',
              builder: (BuildContext context, GoRouterState state) => RunFlowPage(
                runId: state.pathParameters['runId'] ?? '',
                node: state.uri.queryParameters[workflowFlowNodeParameter],
              ),
            ),
          ],
        ),
      ],
    ),
    // The flow of a workflow, without a run (plan 36, B-30).
    GoRoute(
      path: ':workflowId/flow',
      name: 'workflow-flow',
      builder: (BuildContext context, GoRouterState state) =>
          WorkflowFlowPage(workflowId: state.pathParameters['workflowId'] ?? ''),
    ),
    GoRoute(
      path: ':workflowId/run',
      name: 'workflow-start',
      builder: (BuildContext context, GoRouterState state) =>
          ManualRunPage(workflowId: state.pathParameters['workflowId'] ?? ''),
    ),
  ],
);

/// The trail of a live session's calls of one kind — the tool card's own "Trail" link (plan 26,
/// B-32), reachable nowhere else.
GoRoute auditTrailPageRoute() => GoRoute(
  path: auditTrailRoute,
  name: 'audit-trail',
  builder: (BuildContext context, GoRouterState state) => AuditTrailPage(
    sessionId: state.uri.queryParameters[auditTrailSessionParameter] ?? '',
    kind: state.uri.queryParameters[auditTrailKindParameter] ?? '',
  ),
);

/// "Logs and diagnostics" (plan 18, D-08): the health, and the logs beside it with the chain of a
/// trace above them — "back" from the chain lands on the logs.
List<GoRoute> diagnosticsPageRoutes() => <GoRoute>[
  GoRoute(
    path: healthRoute,
    name: 'health',
    builder: (BuildContext context, GoRouterState state) => const HealthPage(),
  ),
  GoRoute(
    path: logsRoute,
    name: 'logs',
    builder: (BuildContext context, GoRouterState state) =>
        LogsPage(filter: logFilterFromQuery(state.uri.queryParameters)),
    routes: <RouteBase>[
      GoRoute(
        path: logsTraceRoute.substring(logsRoute.length + 1),
        name: 'logs-trace',
        builder: (BuildContext context, GoRouterState state) =>
            TracePage(traceId: state.uri.queryParameters[traceIdParameter] ?? ''),
      ),
    ],
  ),
];

/// Builds the router.
GoRouter buildRouter(Ref ref) {
  final GoRouter router = GoRouter(
    initialLocation: sessionRoute,
    // A page stacked over the session covers it: the platform hears that none is on screen (B-08).
    observers: <NavigatorObserver>[pageObserver],
    redirect: (BuildContext context, GoRouterState state) => redirectFor(
      session: ref.read(authControllerProvider),
      location: state.matchedLocation,
      hasOrigin: ref.read(hasOriginProvider),
    ),
    routes: <RouteBase>[
      // The folders home (plan 10, D-27). What a person reaches by link — a folder, a session, a
      // notification's question — sits **under** it, so going there by address leaves the home
      // behind: "back" lands somewhere instead of closing the app (B-43).
      GoRoute(
        path: sessionRoute,
        name: 'home',
        builder: (BuildContext context, GoRouterState state) => const FoldersPage(),
        routes: <RouteBase>[
          GoRoute(
            path: folderRoute.substring(1),
            name: 'folder',
            builder: (BuildContext context, GoRouterState state) =>
                FolderPage(workspacePath: state.uri.queryParameters[workspacePathParameter] ?? ''),
          ),
          GoRoute(
            path: 'sessions/:sessionId',
            name: 'session-live',
            builder: (BuildContext context, GoRouterState state) => SessionPage(
              sessionId: state.pathParameters['sessionId'] ?? '',
              focusRequest: state.uri.queryParameters[requestParameter],
            ),
            routes: <RouteBase>[
              // A notification's target. Nested under its session, so "back" lands on the session
              // the request belongs to — and the screen revalidates against the server before it
              // shows anything, because the notification may be older than the request's fate
              // (S-45).
              GoRoute(
                path: 'permissions/:requestId',
                name: 'session-permission',
                builder: (BuildContext context, GoRouterState state) => PermissionPage(
                  sessionId: state.pathParameters['sessionId'] ?? '',
                  requestId: state.pathParameters['requestId'] ?? '',
                ),
              ),
            ],
          ),
        ],
      ),
      GoRoute(
        path: pingRoute,
        name: 'ping',
        builder: (BuildContext context, GoRouterState state) => const SessionPingPage(),
      ),
      GoRoute(
        path: signInRoute,
        name: 'signIn',
        builder: (BuildContext context, GoRouterState state) => const SignInPage(),
      ),
      GoRoute(
        path: connectionRoute,
        name: 'connection',
        builder: (BuildContext context, GoRouterState state) => const ConnectionPage(),
      ),
      GoRoute(
        path: workspacesRoute,
        name: 'workspaces',
        builder: (BuildContext context, GoRouterState state) => const WorkspaceListPage(),
        routes: <RouteBase>[
          GoRoute(
            path: folderBrowseRoute.substring(workspacesRoute.length + 1),
            name: 'folder-browse',
            builder: (BuildContext context, GoRouterState state) =>
                FolderBrowsePage(path: state.uri.queryParameters[browsePathParameter] ?? ''),
          ),
        ],
      ),
      GoRoute(
        path: diagnosticsRoute,
        name: 'diagnostics',
        builder: (BuildContext context, GoRouterState state) => const DiagnosticsPage(),
      ),
      ...diagnosticsPageRoutes(),
      GoRoute(
        path: agentRoute,
        name: 'agent',
        builder: (BuildContext context, GoRouterState state) => const AgentPage(),
      ),
      GoRoute(
        path: rulesRoute,
        name: 'rules',
        builder: (BuildContext context, GoRouterState state) => const RulesPage(),
      ),
      GoRoute(
        path: mailRoute,
        name: 'mail',
        builder: (BuildContext context, GoRouterState state) => const MailPage(),
      ),
      GoRoute(
        path: decisionsRoute,
        name: 'decisions',
        builder: (BuildContext context, GoRouterState state) => const DecisionInboxPage(),
        routes: <RouteBase>[
          GoRoute(
            path: ':decisionId',
            builder: (BuildContext context, GoRouterState state) =>
                DecisionPage(decisionId: state.pathParameters['decisionId'] ?? ''),
          ),
        ],
      ),
      workflowPageRoute(),
      auditTrailPageRoute(),
      GoRoute(
        path: historyRoute,
        name: 'history',
        builder: (BuildContext context, GoRouterState state) => ConversationListPage(
          workspacePath: state.uri.queryParameters[workspacePathParameter] ?? '',
        ),
        routes: <RouteBase>[
          // Nested under the list, so "back" lands on the conversations of the same workspace —
          // the address carries that workspace for exactly this reason.
          GoRoute(
            path: ':engine/:conversationId',
            name: 'history-conversation',
            builder: (BuildContext context, GoRouterState state) => ConversationHistoryPage(
              conversation: _conversationOf(state),
              workspacePath: state.uri.queryParameters[workspacePathParameter],
            ),
          ),
        ],
      ),
      fileViewerPageRoute(),
      GoRoute(
        path: draftRoute,
        name: 'draft',
        builder: (BuildContext context, GoRouterState state) =>
            DraftPage(workspacePath: state.uri.queryParameters[workspacePathParameter] ?? ''),
      ),
    ],
  );

  // The guard lives in the router, not inside a widget: a redirect decided in `build` fires
  // after the wrong screen has already been shown.
  ref
    ..listen(
      authControllerProvider,
      (AsyncValue<AuthSession?>? previous, AsyncValue<AuthSession?> next) => router.refresh(),
    )
    // An address chosen, or the last one gone, moves the app on or back to the address screen.
    ..listen(hasOriginProvider, (bool? previous, bool next) => router.refresh());

  // A tap on a notification arrives from the platform, with no widget involved. This is where it
  // becomes navigation — and the acknowledgement is what stops the app dragging itself back to
  // the same screen on every rebuild.
  ref.listen<String?>(deepLinkControllerProvider, (String? previous, String? location) {
    if (location != null) {
      ref.read(deepLinkControllerProvider.notifier).acknowledge();
      router.go(location);
    }
  });

  ref.onDispose(router.dispose);

  return router;
}

/// The conversation an address of the history names: its engine and its id, both segments of it.
ConversationKey _conversationOf(GoRouterState state) => ConversationKey(
  engine: state.pathParameters['engine'] ?? '',
  id: state.pathParameters['conversationId'] ?? '',
);

/// The folders a run of a model may work in: the ones open in the app, then the recent ones — each
/// once (plan 34, B-34). Composed here, where both features are known.
/// Reads the person's folders again, for the form of a model as it opens (plan 34, D-94).
Future<void> refreshTemplateFolders(WidgetRef ref) =>
    ref.read(foldersHomeControllerProvider.notifier).reload();

List<String> templateFolders(WidgetRef ref) {
  final FoldersHome? home = ref.watch(foldersHomeControllerProvider).value;
  return <String>{
    for (final OpenFolderEntry folder in home?.open ?? const <OpenFolderEntry>[]) folder.path,
    for (final RecentFolder folder in home?.recent ?? const <RecentFolder>[]) folder.path,
  }.toList();
}
