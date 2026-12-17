/** Public surface of the `session` feature. */
export { ConversationReader } from './components/ConversationReader';
export { Conversation } from './components/Conversation';
export type { ConversationProps } from './components/Conversation';
export { requestToolReveal } from './store/tool-reveal.store';
export { registerSessionsView, SESSIONS_VIEW } from './components/sessions/registration';
export { registerAgentChanges } from './register-changes';
export { addTextToAgentContext, registerAgentContext } from './register-context';
export { MentionList } from './components/composer/CompletionList';
export { useFileMention } from './hooks/useFileMention';
export { mentionProviders } from './lib/mention-providers';
export type { MentionProvider } from './lib/mention-providers';
export type { ContextItem } from './types/context';
export { AnsiText } from './components/conversation/AnsiText';
export {
  hasToolResult,
  ToolOutputView,
  toolOutputText,
} from './components/conversation/ToolOutputView';
export { useToolResults } from './hooks/useToolResult';
export type { ToolResult, ToolResultRequest } from './hooks/useToolResult';
export { ChangesView } from './components/changes/ChangesView';
export { AgentPanel } from './components/panel/AgentPanel';
export { PanelCommands } from './components/panel/PanelCommands';
export { Notifiers } from './components/panel/Notifiers';
export { usePanelSessions } from './hooks/usePanelTabs';
export { useAgentPanel } from './hooks/useAgentPanel';
export type { EffortLevel, PanelMode, PanelPane } from './store/agent-panel.store';
export { useActiveAgentName, useEngineCapabilities, useEngines } from './hooks/useEngines';
export type { Engines } from './hooks/useEngines';
export { canDo } from './lib/capabilities';
export type { CapabilityFlag } from './lib/capabilities';
export type { EngineCapabilities } from './types/engine';
export { levelName } from './lib/effort-levels';
export type { InstallationModel } from './types/insight';
export { forgetAgentPanel } from './store/agent-panel.store';
export { SessionScreen } from './components/SessionScreen';
export { useLiveSession } from './hooks/useLiveSession';
export { useSetPermissionMode } from './hooks/useSetPermissionMode';
export { SESSION_LINK_GONE, useSessionLink } from './hooks/useSessionLink';
export type { SessionLinkState } from './hooks/useSessionLink';
export { KeepSessionAttached } from './components/KeepSessionAttached';
export { KeepAgentNames } from './components/KeepAgentNames';
export {
  createLiveSessionStore,
  forgetLiveSessions,
  liveSessionStoreOf,
} from './store/live-session.store';
export type { LiveSessionStore } from './store/live-session.store';
export type {
  SessionCloseReason,
  SessionStatus,
  StreamMessage,
  ToolExecution,
} from './types/live-session';
export { toConversationSummary } from './services/history.service';
export type {
  ConversationActivity,
  ConversationOrigin,
  ConversationSummary,
} from './types/history';
export { useFollowTail } from './hooks/useFollowTail';
export type { ScrollKeeper, TailControl } from './hooks/useFollowTail';
export { LiveWorking } from './components/LiveWorking';
