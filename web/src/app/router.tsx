import {
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  Outlet,
  redirect,
} from '@tanstack/react-router';

import {
  agentSettingsSections,
  firstAgentSectionId,
  readAgentSettingsSearch,
  sectionsForEngine,
} from '@/features/agent-settings';
import { CALLBACK_PATH } from '@/features/auth';
import { readDevicesSearch } from '@/features/devices';
import { readRunSearch } from '@/features/workflow';
import { readEditorSearch } from './editor-search';
import { validateLogsSearch } from '@/features/diagnostics';
import { readNewRuleSearch, readRulesSearch } from '@/features/permission';
import { firstSectionId, readSettingsSearch, settingsSections } from '@/features/settings';
import { readUsageSearch } from '@/features/usage';
import { AboutRoute } from './AboutRoute';
import { AgentSettingsRoute } from './AgentSettingsRoute';
import { App } from './App';
import { AuditEventRoute, AuditInvocationRoute, AuditToolUseRoute } from './AuditItemRoutes';
import { AuditRoute, readAuditSearch } from './AuditRoute';
import type { AuditSearch } from '@/features/audit';
import { Callback } from './Callback';
import { DecisionRoute, DecisionsRoute } from './DecisionsRoute';
import {
  RunRoute,
  RunsRoute,
  TemplatesRoute,
  WorkflowEditorRoute,
  WorkflowsRoute,
} from './WorkflowsRoute';
import { DevicesRoute } from './DevicesRoute';
import { DiagnosticsHealthRoute } from './DiagnosticsHealthRoute';
import { DiagnosticsLogsRoute } from './DiagnosticsLogsRoute';
import { FramedOutlet } from './FramedOutlet';
import { NewRuleRoute } from './NewRuleRoute';
import { NotFoundRoute } from './NotFoundRoute';
import { RuleRoute } from './RuleRoute';
import { RulesRoute } from './RulesRoute';
import { SettingsRoute } from './SettingsRoute';
import { TestCommandRoute } from './TestCommandRoute';
import { readWorkbenchSearch } from './workbench-location';
import { WorkbenchRoute } from './WorkbenchRoute';
// The composition root of the engine extensions (ADR-025): imported here, not only from
// `main.tsx`, so a test that builds its own router from `routeTree` (`mountApp`) sees the same
// registrations the real app does — the same reason `WorkbenchRoute` already pulls the editor's in.
import '@/app/engines';

/**
 * The routes.
 *
 * What is navigable lives in the URL, not in state — the test is whether pasting the link on
 * another device reproduces the screen. See docs/architecture/web/04-state-and-data.md.
 */
const rootRoute = createRootRoute({ component: Outlet, notFoundComponent: NotFoundRoute });

const callbackRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: CALLBACK_PATH,
  component: Callback,
});

/**
 * The frame, and its sign-in gate — every screen below it is inside both, and none can forget
 * either (plan 06, B-18). A layout without a path of its own: the addresses do not change.
 */
const frameRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: '_frame',
  component: FramedOutlet,
});

const indexRoute = createRoute({ getParentRoute: () => frameRoute, path: '/', component: App });

/**
 * The workbench, with the folder of the active tab in the **search**
 * ([06 · D-06](../../../docs/plans/06-workbench/decisions.md#d-06--a-url-do-workbench)).
 *
 * An address that names no folder is not an error: it is somebody who has not picked one yet, and
 * the welcome screen is where one is picked (plan 06, S-03).
 */
const workbenchRoute = createRoute({
  getParentRoute: () => frameRoute,
  path: '/workbench',
  // Always a string, empty when the link names no folder. Returned even then: the router keeps the
  // keys a validation leaves out, so a dropped `?folder=123` would come back as the number. The
  // active file of the editor (plan 07) goes along when the link names one.
  validateSearch: (
    search: Readonly<Record<string, unknown>>,
  ): {
    folder: string;
    file?: string | undefined;
    session?: string | undefined;
    conversation?: string | undefined;
    around?: string | undefined;
    q?: string | undefined;
    isRegex?: boolean | undefined;
    caseSensitive?: boolean | undefined;
    wholeWord?: boolean | undefined;
    include?: string | undefined;
    exclude?: string | undefined;
    useIgnoreFiles?: boolean | undefined;
    onlyOpenEditors?: boolean | undefined;
  } => {
    const {
      folder = '',
      file,
      session,
      conversation,
      around,
      q,
      isRegex,
      caseSensitive,
      wholeWord,
      include,
      exclude,
      useIgnoreFiles,
      onlyOpenEditors,
    } = readWorkbenchSearch(search);
    return {
      folder,
      file,
      session,
      conversation,
      around,
      q,
      isRegex,
      caseSensitive,
      wholeWord,
      include,
      exclude,
      useIgnoreFiles,
      onlyOpenEditors,
    };
  },
  beforeLoad: ({ search }) => {
    if (search.folder === '') {
      throw redirect({ to: '/', replace: true });
    }
  },
  component: WorkbenchRoute,
});

/** What the user authorised in advance, in a route of its own so revoking is one click away. */
const rulesRoute = createRoute({
  getParentRoute: () => frameRoute,
  path: '/rules',
  validateSearch: readRulesSearch,
  component: RulesRoute,
});

/**
 * One rule by id, in any state — where a trail entry leads to the rule that answered it.
 *
 * A sibling of `/rules`, not nested under it, opened over the same list (S-222): the same
 * `validateSearch` as `/rules`, so the list underneath keeps the filters the rule was opened from.
 */
const ruleRoute = createRoute({
  getParentRoute: () => frameRoute,
  path: '/rules/$ruleId',
  validateSearch: readRulesSearch,
  component: RuleRoute,
});

/**
 * The rule-authoring wizard (plan 15, B-27, D-19) — a static segment, never colliding with
 * `/rules/$ruleId`: no rule's own id is ever `new` (ULIDs), and a static route always wins a
 * dynamic one at the same depth. The draft lives in the search, so Recriar and (once it exists)
 * "criar regra a partir desta invocação" can hand off to it without a store of their own.
 */
const newRuleRoute = createRoute({
  getParentRoute: () => frameRoute,
  path: '/rules/new',
  validateSearch: readNewRuleSearch,
  component: NewRuleRoute,
});

/**
 * "Testar um comando" on its own (plan 15, B-28) — a static segment, same reasoning as
 * `/rules/new` above: no rule ever has `test` for an id. No search of its own: the panel's own
 * fields always start empty here, unlike the wizard's draft.
 */
const testCommandRoute = createRoute({
  getParentRoute: () => frameRoute,
  path: '/rules/test',
  component: TestCommandRoute,
});

/** The trail, with its filters in the search so a filtered trail is a link. */
const auditRoute = createRoute({
  getParentRoute: () => frameRoute,
  path: '/audit',
  // The names of an older link (`sessionId`, `toolName`, `ruleId`) are read as the new ones and
  // dropped: the router keeps the keys a validation leaves out, and the address would carry both.
  validateSearch: (
    search: Readonly<Record<string, unknown>>,
  ): AuditSearch & {
    readonly sessionId?: undefined;
    readonly toolName?: undefined;
    readonly ruleId?: undefined;
  } => ({
    ...readAuditSearch(search),
    sessionId: undefined,
    toolName: undefined,
    ruleId: undefined,
  }),
  component: AuditRoute,
});

/** One invocation at its permanent address (plan 14, B-22): a link that survives the sign-in. */
const auditInvocationRoute = createRoute({
  getParentRoute: () => frameRoute,
  path: '/audit/invocations/$invocationId',
  component: AuditInvocationRoute,
});

/** One invocation by the pair a tool card knows (plan 14, B-33). */
const auditToolUseRoute = createRoute({
  getParentRoute: () => frameRoute,
  path: '/audit/calls/$sessionId/$toolUseId',
  component: AuditToolUseRoute,
});

/** One fact of the account at its permanent address (plan 14, B-22). */
const auditEventRoute = createRoute({
  getParentRoute: () => frameRoute,
  path: '/audit/events/$eventId',
  component: AuditEventRoute,
});

/** The decision box (plan 31, B-13, D-17): everything waiting for the person, from every session. */
const decisionsRoute = createRoute({
  getParentRoute: () => frameRoute,
  path: '/decisions',
  component: DecisionsRoute,
});

/** One decision by its link — a push, the trail, a notification (plan 31, B-15). */
const decisionRoute = createRoute({
  getParentRoute: () => frameRoute,
  path: '/decisions/$decisionId',
  component: DecisionRoute,
});

/** The workflows of the user (plan 32, B-36): list, review and turn on, import, export, run. */
const workflowsRoute = createRoute({
  getParentRoute: () => frameRoute,
  path: '/workflows',
  // The workflow "Customize" just created, marked in the list (plan 34, B-30).
  validateSearch: (search: Readonly<Record<string, unknown>>): { created?: string | undefined } =>
    typeof search['created'] === 'string' ? { created: search['created'] } : {},
  component: WorkflowsRoute,
});

/**
 * The editor of one workflow (plan 36, B-08): the canvas, the text and the form of a node — and, from
 * a run, the run it edits for (B-25).
 */
const workflowEditorRoute = createRoute({
  getParentRoute: () => frameRoute,
  path: '/workflows/$workflowId/edit',
  validateSearch: readEditorSearch,
  component: WorkflowEditorRoute,
});

/** "Start from a model" (plan 34, B-30) — a static segment, never one run's id. */
const templatesRoute = createRoute({
  getParentRoute: () => frameRoute,
  path: '/workflows/run',
  component: TemplatesRoute,
});

/** The runs of the user, live (plan 32, B-37). */
const workflowRunsRoute = createRoute({
  getParentRoute: () => frameRoute,
  path: '/workflows/runs',
  component: RunsRoute,
});

/**
 * One run, its panel (plan 32, B-38) — what a push, the badge of a session and the list open; its
 * tab, and on the flow the node and the batch, in the search (plan 36, S-126).
 */
const workflowRunRoute = createRoute({
  getParentRoute: () => frameRoute,
  path: '/workflows/runs/$runId',
  validateSearch: readRunSearch,
  component: RunRoute,
});

/**
 * The phones that may answer a permission request — a screen of its own, not a setting (B-29), with
 * its filters, order, open device and approval in the search (plan 17, B-16).
 */
const devicesRoute = createRoute({
  getParentRoute: () => frameRoute,
  path: '/devices',
  validateSearch: readDevicesSearch,
  component: DevicesRoute,
});

/**
 * Logs and diagnostics: one entry of the navigation, two screens (plan 18, D-08). `/diagnostics`
 * alone opens the health — the one that answers "is everything all right?" —, with the address
 * replaced, as `/settings` opens its first section.
 */
const diagnosticsRoute = createRoute({
  getParentRoute: () => frameRoute,
  path: '/diagnostics',
  beforeLoad: () => {
    throw redirect({ to: '/diagnostics/health', replace: true });
  },
});

/** The health of the installation, with the connection and the round trip (plan 06, B-30). */
const diagnosticsHealthRoute = createRoute({
  getParentRoute: () => frameRoute,
  path: '/diagnostics/health',
  component: DiagnosticsHealthRoute,
});

/** The backend's own log, its filters in the search so a filtered view is a link (plan 18, B-07). */
const diagnosticsLogsRoute = createRoute({
  getParentRoute: () => frameRoute,
  path: '/diagnostics/logs',
  validateSearch: validateLogsSearch,
  component: DiagnosticsLogsRoute,
});

/**
 * "Usage and cost" (plan 16, B-05): the tab, the period, the filters and a table's order in the
 * search, validated field by field (S-06). Loaded on demand — the chart weighs nothing in the bundle
 * of the other screens (B-14).
 */
const usageRoute = createRoute({
  getParentRoute: () => frameRoute,
  path: '/usage',
  validateSearch: readUsageSearch,
  component: lazyRouteComponent(() => import('./UsageRoute'), 'UsageRoute'),
});

/**
 * The detail of a session beside the usage screen, reached by its own link (B-19) — the same search
 * as `/usage`, so the screen underneath keeps the filters it was opened from.
 */
const usageSessionRoute = createRoute({
  getParentRoute: () => frameRoute,
  path: '/usage/sessions/$sessionId',
  validateSearch: readUsageSearch,
  component: lazyRouteComponent(() => import('./UsageRoute'), 'UsageSessionRoute'),
});

/** The detail of a conversation beside the usage screen, by engine and id (B-19). */
const usageConversationRoute = createRoute({
  getParentRoute: () => frameRoute,
  path: '/usage/conversations/$engine/$conversationId',
  validateSearch: readUsageSearch,
  component: lazyRouteComponent(() => import('./UsageRoute'), 'UsageConversationRoute'),
});

/** `/settings` alone is the first section: the address always says which one is on screen. */
const settingsIndexRoute = createRoute({
  getParentRoute: () => frameRoute,
  path: '/settings',
  beforeLoad: () => {
    throw redirect({
      to: '/settings/$section',
      params: { section: firstSectionId(settingsSections.entries()) },
      replace: true,
    });
  },
});

/**
 * The app's Settings, one section at a time, the section in the path. A section nobody registered —
 * an old link, a plan not installed — lands on the first one, without an error (plan 06, S-142).
 */
const settingsRoute = createRoute({
  getParentRoute: () => frameRoute,
  path: '/settings/$section',
  validateSearch: readSettingsSearch,
  beforeLoad: ({ params }) => {
    const entries = settingsSections.entries();
    const first = firstSectionId(entries);

    if (params.section !== first && !entries.some((entry) => entry.id === params.section)) {
      throw redirect({ to: '/settings/$section', params: { section: first }, replace: true });
    }
  },
  component: SettingsRoute,
});

/**
 * How an engine works on this machine (plan 13; plan 28, B-36, B-38): the engine in the path, the
 * section and the folder in the search, so the link reproduces the screen.
 *
 * A section nobody knows for this engine is sent to the first one it has, the same discipline as
 * `/settings/$section` — not silently shown as if it were, since which sections exist depends on
 * which engine is in the path, known only here, with `params` in hand.
 */
const agentSettingsRoute = createRoute({
  getParentRoute: () => frameRoute,
  path: '/settings/agents/$engine',
  validateSearch: readAgentSettingsSearch,
  beforeLoad: ({ params, search }) => {
    const entries = sectionsForEngine(agentSettingsSections.entries(), params.engine);
    const first = firstAgentSectionId(entries);

    if (!entries.some((entry) => entry.id === search.section)) {
      throw redirect({
        to: '/settings/agents/$engine',
        params,
        search: { ...search, section: first },
        replace: true,
      });
    }
  },
  component: AgentSettingsRoute,
});

/** The versions of the installation, the documentation and the license (B-32). */
const aboutRoute = createRoute({
  getParentRoute: () => frameRoute,
  path: '/about',
  component: AboutRoute,
});

/**
 * Every route, as one tree — exported so a test can mount the real table on a memory history.
 *
 * The map is in docs/architecture/web/04-state-and-data.md#o-mapa-de-rotas. Anything under an
 * engine extension's own old REST prefix (`v-1`) is deliberately absent, and so is the address plan
 * 13 gave this screen before plan 28 (B-38) moved it to `/settings/agents/$engine`: an
 * address nobody registered answers the translated not-found, never an empty screen, the same
 * discipline `/sessions/$sessionId`, `/history` and `/history/$conversationId` already set, removed
 * without a compatibility link
 * ([06 · D-07](../../../docs/plans/06-workbench/decisions.md#d-07--o-destino-da-home-e-das-rotas-antigas)):
 * the live session is in the tab of its folder, and the history comes back with plan 08.
 */
export const routeTree = rootRoute.addChildren([
  callbackRoute,
  frameRoute.addChildren([
    indexRoute,
    workbenchRoute,
    rulesRoute,
    newRuleRoute,
    testCommandRoute,
    ruleRoute,
    auditRoute,
    auditInvocationRoute,
    auditToolUseRoute,
    auditEventRoute,
    decisionsRoute,
    workflowsRoute,
    workflowEditorRoute,
    templatesRoute,
    workflowRunsRoute,
    workflowRunRoute,
    decisionRoute,
    devicesRoute,
    diagnosticsRoute,
    diagnosticsHealthRoute,
    diagnosticsLogsRoute,
    usageRoute,
    usageSessionRoute,
    usageConversationRoute,
    settingsIndexRoute,
    settingsRoute,
    agentSettingsRoute,
    aboutRoute,
  ]),
]);

export const router = createRouter({ routeTree });

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
