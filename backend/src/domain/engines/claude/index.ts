// The public surface of the domain of the Claude extension (plan 28, B-36, B-37): what only Claude
// has as a rule — its account and installation, its menu, its output styles, its plugins and skills.
// The core never imports it; the composition and the rest of the extension do.
export { PluginForbiddenError } from './errors/plugin-forbidden.error';
export { PluginMarketplaceNotAllowedError } from './errors/plugin-marketplace-not-allowed.error';
export { PluginNotFoundError } from './errors/plugin-not-found.error';
export { PluginPathInvalidError } from './errors/plugin-path-invalid.error';
export { PluginSourceUnavailableError } from './errors/plugin-source-unavailable.error';
export { SkillNameInvalidError } from './errors/skill-name-invalid.error';
export { ProbeInProgressError } from './errors/probe-in-progress.error';
export { ProbeRateLimitedError } from './errors/probe-rate-limited.error';
export { CLAUDE_HEALTH_FIXES, claudeHealthFixKey } from './services/health-fixes';
export { accountStateOf } from './services/account-state';
export {
  PLUGIN_NAME_PATTERN,
  PLUGIN_ORIGINS,
  PLUGIN_STATES,
  pluginStateOf,
} from './entities/plugin.entity';
export type {
  PluginIdentity,
  PluginManifest,
  PluginOrigin,
  PluginState,
} from './entities/plugin.entity';
export { digestOfPluginManifest } from './services/plugin-manifest-digest';
export { describePlugin, describePluginUpdate } from './services/plugin-description';
export type { PluginDescription, PluginSourceOrigin } from './services/plugin-description';
export { diffPluginManifests } from './services/plugin-manifest-diff';
export type { PluginManifestDiff } from './services/plugin-manifest-diff';
export { effectivePluginState, entryOriginOf } from './entities/marketplace-plugin.entity';
export type {
  MarketplaceEntryOrigin,
  MarketplaceManifest,
  MarketplacePluginEntry,
} from './entities/marketplace-plugin.entity';
export {
  BLOCKED_URL_KIND,
  UNKNOWN_SOURCE_KIND,
  externalUrlRefusal,
  marketplaceEntrySourceOf,
  pinOf,
} from './services/marketplace-entry-source';
export type { MarketplaceEntrySource } from './services/marketplace-entry-source';
export type { AccountState } from './services/account-state';
export {
  CLAUDE_COMMAND_MENU,
  SUGGESTED_COMMANDS,
  SYSTEM_SKILLS_PLUGIN,
  USER_SKILLS_PLUGIN,
} from './services/command-menu';
export {
  effectiveOutputStyle,
  NO_OUTPUT_STYLE,
  outputStyleForSession,
} from './services/output-style-defaults';
export type { FolderOutputStyle, OutputStyleDefaults } from './services/output-style-defaults';
export { claudeInitializationOf } from './value-objects/claude-installation.value-object';
export type {
  ClaudeAccount,
  ClaudeInitialization,
} from './value-objects/claude-installation.value-object';
export {
  agentRisksOf,
  memoryDiverges,
  memoryFileCandidatesOf,
  memoryLoadedByRule,
  permissionRuleViewsOf,
} from './entities/project-config.entity';
export {
  isValidSkillName,
  skillFrontmatterDeclaresHook,
  skillLabelOf,
  skillOriginOf,
  SKILL_NAME_MAX_LENGTH,
  SKILL_NAME_PATTERN,
} from './entities/skill.entity';
export {
  rateLimitsApplyTo,
  rateLimitWindowOf,
  rateLimitWindowsFromUsageProbe,
} from './usage/rate-limit-window';
export type { RateLimitStatus, RateLimitWindow } from './usage/rate-limit-window';
export { cumulativeUsageOf, NO_USAGE, turnDelta } from './usage/turn-delta';
export type {
  CumulativeUsage,
  ModelCumulative,
  ModelDelta,
  TurnContext,
  TurnDelta,
} from './usage/turn-delta';
export { baselineFromJson, baselineToJson } from './usage/engine-baseline';
export type { ProjectSkillView, SkillOrigin, SkillUnloadedReason } from './entities/skill.entity';
export { digestOfSkillSources } from './services/skill-source-digest';
export type { SkillSourceFingerprint } from './services/skill-source-digest';
export {
  DEFAULT_SKILL_PREFERENCES,
  effectiveSkillPreferences,
  isOriginEnabled,
  isSkillEnabled,
  NO_SKILL_PREFERENCES,
  sameSkillPreferences,
  skillsOptionFor,
  widenedOrigin,
} from './services/skill-preferences';
export type {
  FolderSkillPreferences,
  ResolvedSkillPreferences,
  SkillPreferences,
  SkillPreferencesDefaults,
  ToggleableSkillOrigin,
} from './services/skill-preferences';
export type {
  AgentFrontmatter,
  AgentRisk,
  MemoryFileCandidate,
  MemoryFileOrigin,
  MemoryFileView,
  ProjectAgentView,
  ProjectCommandView,
  ProjectConfigIssue,
  ProjectConfigIssueReason,
  ProjectConfigView,
  ProjectHookView,
  ProjectOutputStyleView,
  ProjectPermissionRuleView,
  ProjectPluginsDeclaration,
} from './entities/project-config.entity';
