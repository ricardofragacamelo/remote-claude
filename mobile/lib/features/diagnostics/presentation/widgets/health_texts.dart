/// What the health screen says of each item: the keys the backend sends — `messageKey`, `fixKey` —
/// read into the ARB catalogue's sentences, with the item's own `params` (plan 18, B-44, D-22).
///
/// The backend sends `diagnostics.check.database`; the catalogue exposes `diagnosticsCheckDatabase`.
/// This is the one place that knows both spellings — by table rather than by `switch`, so a key added
/// is a line added. A key of an engine's namespace is its extension's to translate (D-55): the core
/// never names one.
library;

import 'package:remote_claude/features/diagnostics/domain/entities/health.dart';
import 'package:remote_claude/features/diagnostics/presentation/engine_health.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// One sentence of the catalogue, from the params of an item.
typedef Said = String Function(AppLocalizations l10n, Map<String, String> p);

String _p(Map<String, String> params, String name) => params[name] ?? '';

/// What a check says, by its `messageKey`.
final Map<String, Said> checkSentences = <String, Said>{
  'diagnostics.check.process': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsCheckProcess(_p(p, 'version'), _p(p, 'node')),
  'diagnostics.check.processStrained': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsCheckProcessStrained,
  'diagnostics.check.database': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsCheckDatabase,
  'diagnostics.check.migrations': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsCheckMigrations(_p(p, 'count')),
  'diagnostics.check.allowlist': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsCheckAllowlist(_p(p, 'roots')),
  'diagnostics.check.identity': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsCheckIdentity,
  'diagnostics.check.sessions': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsCheckSessions(_p(p, 'live'), _p(p, 'limit')),
  'diagnostics.check.gateway': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsCheckGateway(_p(p, 'connections')),
  'diagnostics.check.push': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsCheckPush,
  'diagnostics.check.mail': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsCheckMail,
  'diagnostics.check.mailOff': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsCheckMailOff,
  'diagnostics.check.logBuffer': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsCheckLogBuffer(_p(p, 'minutes')),
  'diagnostics.check.logBufferFailures': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsCheckLogBufferFailures(_p(p, 'failures')),
  'diagnostics.check.logBufferOff': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsCheckLogBufferOff,
  'diagnostics.check.logLevel': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsCheckLogLevel(_p(p, 'level')),
  'diagnostics.check.logLevelRaised': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsCheckLogLevelRaised(_p(p, 'level'), _p(p, 'configured'), _p(p, 'minutes')),
  'diagnostics.check.disk': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsCheckDisk(_p(p, 'freeMegabytes')),
  'diagnostics.check.audit': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsCheckAudit,
  'diagnostics.check.auditPending': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsCheckAuditPending,
  'diagnostics.check.auditOff': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsCheckAuditOff,
  'diagnostics.check.auditFailed': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsCheckAuditFailed,
  'diagnostics.check.engine': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsCheckEngine(_p(p, 'agent'), _p(p, 'version')),
  'diagnostics.check.engineLoginUnknown': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsCheckEngineLoginUnknown(_p(p, 'agent'), _p(p, 'version')),
  'diagnostics.check.engineUnavailable': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsCheckEngineUnavailable(_p(p, 'agent')),
  'diagnostics.check.watchers': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsCheckWatchers(_p(p, 'count')),
  'diagnostics.check.terminals': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsCheckTerminals(_p(p, 'count'), _p(p, 'limit')),
  'diagnostics.check.terminalsAtLimit': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsCheckTerminalsAtLimit(_p(p, 'limit')),
  'diagnostics.check.workflows': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsCheckWorkflows(_p(p, 'active'), _p(p, 'discarded'), _p(p, 'parked')),
  'diagnostics.reason.checkTimeout': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsReasonCheckTimeout,
  'diagnostics.reason.checkCrashed': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsReasonCheckCrashed,
  'diagnostics.reason.databaseUnreachable': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsReasonDatabaseUnreachable,
  'diagnostics.reason.migrationsPending': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsReasonMigrationsPending,
  'diagnostics.reason.migrationsAhead': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsReasonMigrationsAhead,
  'diagnostics.reason.allowlistInvalid': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsReasonAllowlistInvalid,
  'diagnostics.reason.allowlistRootMissing': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsReasonAllowlistRootMissing,
  'diagnostics.reason.sessionsAtLimit': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsReasonSessionsAtLimit,
  'diagnostics.reason.pushUnconfigured': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsReasonPushUnconfigured,
  'diagnostics.reason.mailPasswordUnreadable': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsReasonMailPasswordUnreadable,
  'diagnostics.reason.identityUnreachable': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsReasonIdentityUnreachable,
  'diagnostics.reason.logBufferEvicting': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsReasonLogBufferEvicting,
  'diagnostics.reason.diskLow': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsReasonDiskLow,
  'diagnostics.reason.logLevelElevated': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsReasonLogLevelElevated,
  'diagnostics.reason.agentNotInstalled': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsReasonAgentNotInstalled(_p(p, 'agent')),
  'diagnostics.reason.agentNotAuthenticated': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsReasonAgentNotAuthenticated(_p(p, 'agent')),
};

/// What to do, by `fixKey`.
final Map<String, Said> fixSentences = <String, Said>{
  'diagnostics.fix.checkTimeout': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsFixCheckTimeout,
  'diagnostics.fix.checkCrashed': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsFixCheckCrashed,
  'diagnostics.fix.databaseUnreachable': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsFixDatabaseUnreachable,
  'diagnostics.fix.migrationsPending': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsFixMigrationsPending,
  'diagnostics.fix.migrationsAhead': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsFixMigrationsAhead,
  'diagnostics.fix.allowlistInvalid': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsFixAllowlistInvalid,
  'diagnostics.fix.allowlistRootMissing': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsFixAllowlistRootMissing,
  'diagnostics.fix.sessionsAtLimit': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsFixSessionsAtLimit,
  'diagnostics.fix.pushUnconfigured': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsFixPushUnconfigured,
  'diagnostics.fix.mailPasswordUnreadable': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsFixMailPasswordUnreadable,
  'diagnostics.fix.identityUnreachable': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsFixIdentityUnreachable,
  'diagnostics.fix.logBufferEvicting': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsFixLogBufferEvicting,
  'diagnostics.fix.diskLow': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsFixDiskLow,
  'diagnostics.fix.logLevelElevated': (AppLocalizations l10n, Map<String, String> p) =>
      l10n.diagnosticsFixLogLevelElevated,
};

/// The title and the help of each check of the core, by its id — `engine` for an engine's own item.
final Map<String, (String Function(AppLocalizations l10n), String Function(AppLocalizations l10n))>
coreChecks =
    <String, (String Function(AppLocalizations l10n), String Function(AppLocalizations l10n))>{
      'process': (
        (AppLocalizations l10n) => l10n.diagnosticsCheckTitleProcess,
        (AppLocalizations l10n) => l10n.diagnosticsCheckHelpProcess,
      ),
      'database': (
        (AppLocalizations l10n) => l10n.diagnosticsCheckTitleDatabase,
        (AppLocalizations l10n) => l10n.diagnosticsCheckHelpDatabase,
      ),
      'migrations': (
        (AppLocalizations l10n) => l10n.diagnosticsCheckTitleMigrations,
        (AppLocalizations l10n) => l10n.diagnosticsCheckHelpMigrations,
      ),
      'allowlist': (
        (AppLocalizations l10n) => l10n.diagnosticsCheckTitleAllowlist,
        (AppLocalizations l10n) => l10n.diagnosticsCheckHelpAllowlist,
      ),
      'identity': (
        (AppLocalizations l10n) => l10n.diagnosticsCheckTitleIdentity,
        (AppLocalizations l10n) => l10n.diagnosticsCheckHelpIdentity,
      ),
      'sessions': (
        (AppLocalizations l10n) => l10n.diagnosticsCheckTitleSessions,
        (AppLocalizations l10n) => l10n.diagnosticsCheckHelpSessions,
      ),
      'gateway': (
        (AppLocalizations l10n) => l10n.diagnosticsCheckTitleGateway,
        (AppLocalizations l10n) => l10n.diagnosticsCheckHelpGateway,
      ),
      'push': (
        (AppLocalizations l10n) => l10n.diagnosticsCheckTitlePush,
        (AppLocalizations l10n) => l10n.diagnosticsCheckHelpPush,
      ),
      'mail': (
        (AppLocalizations l10n) => l10n.diagnosticsCheckTitleMail,
        (AppLocalizations l10n) => l10n.diagnosticsCheckHelpMail,
      ),
      'logBuffer': (
        (AppLocalizations l10n) => l10n.diagnosticsCheckTitleLogBuffer,
        (AppLocalizations l10n) => l10n.diagnosticsCheckHelpLogBuffer,
      ),
      'logLevel': (
        (AppLocalizations l10n) => l10n.diagnosticsCheckTitleLogLevel,
        (AppLocalizations l10n) => l10n.diagnosticsCheckHelpLogLevel,
      ),
      'disk': (
        (AppLocalizations l10n) => l10n.diagnosticsCheckTitleDisk,
        (AppLocalizations l10n) => l10n.diagnosticsCheckHelpDisk,
      ),
      'audit': (
        (AppLocalizations l10n) => l10n.diagnosticsCheckTitleAudit,
        (AppLocalizations l10n) => l10n.diagnosticsCheckHelpAudit,
      ),
      'watchers': (
        (AppLocalizations l10n) => l10n.diagnosticsCheckTitleWatchers,
        (AppLocalizations l10n) => l10n.diagnosticsCheckHelpWatchers,
      ),
      'terminals': (
        (AppLocalizations l10n) => l10n.diagnosticsCheckTitleTerminals,
        (AppLocalizations l10n) => l10n.diagnosticsCheckHelpTerminals,
      ),
      'workflows': (
        (AppLocalizations l10n) => l10n.diagnosticsCheckTitleWorkflows,
        (AppLocalizations l10n) => l10n.diagnosticsCheckHelpWorkflows,
      ),
      'engine': (
        (AppLocalizations l10n) => l10n.diagnosticsCheckTitleEngine(l10n.diagnosticsHelpAnyAgent),
        (AppLocalizations l10n) => l10n.diagnosticsCheckHelpEngine,
      ),
    };

/// What a check is called (D-51): the core's title; an engine's own item by the engine's name; a
/// check only one engine has by the title its extension gives; and its id when nobody knows it.
String checkTitle(AppLocalizations l10n, HealthItem item) {
  final HealthEngine? engine = item.engine;

  if (item.id.startsWith('engine:') && engine != null) {
    return l10n.diagnosticsCheckTitleEngine(engine.displayName);
  }

  final (String Function(AppLocalizations), String Function(AppLocalizations))? core =
      coreChecks[item.id];
  if (core != null) {
    return core.$1(l10n);
  }

  return _extensionOf(item)?.title?.call(l10n, item.id) ??
      l10n.diagnosticsCheckTitleUnknown(item.id);
}

/// What [item] says — translated by the core, or by its engine's extension, or the sentence that
/// says this build cannot say it: never a dotted key on a screen.
String checkTextOf(AppLocalizations l10n, HealthItem item) =>
    checkSentences[item.messageKey]?.call(l10n, item.params) ??
    _extensionOf(item)?.translate?.call(l10n, item.messageKey, item.params) ??
    l10n.diagnosticsHealthNoText;

/// What to do about [item], or `null` when there is nothing to say.
String? fixText(AppLocalizations l10n, HealthItem item) {
  final String? key = item.fixKey;
  if (key == null) {
    return null;
  }
  return fixSentences[key]?.call(l10n, item.params) ??
      _extensionOf(item)?.translate?.call(l10n, key, item.params);
}

/// How a status is said.
String statusText(AppLocalizations l10n, HealthStatus status) => switch (status) {
  HealthStatus.ok => l10n.diagnosticsHealthStatusOk,
  HealthStatus.warn => l10n.diagnosticsHealthStatusWarn,
  HealthStatus.fail => l10n.diagnosticsHealthStatusFail,
  HealthStatus.timeout => l10n.diagnosticsHealthStatusTimeout,
  HealthStatus.skipped => l10n.diagnosticsHealthStatusSkipped,
  HealthStatus.unknown => l10n.diagnosticsHealthStatusUnknown,
};

/// What a group is called: its category, or its engine's name.
String groupTitle(AppLocalizations l10n, HealthGroup group) => switch (group.category) {
  HealthCategory.server => l10n.diagnosticsHealthCategoryServer,
  HealthCategory.database => l10n.diagnosticsHealthCategoryDatabase,
  HealthCategory.access => l10n.diagnosticsHealthCategoryAccess,
  HealthCategory.mobile => l10n.diagnosticsHealthCategoryMobile,
  HealthCategory.resources => l10n.diagnosticsHealthCategoryResources,
  HealthCategory.engine => group.engine?.displayName ?? l10n.diagnosticsHelpAnyAgent,
};

/// The extension of the engine [item] is about — or the one whose namespace its key is in.
EngineHealthExtension? _extensionOf(HealthItem item) {
  final String? engine = item.engine?.id;
  return (engine == null ? null : engineHealthExtensions[engine]) ??
      engineHealthExtensions.values
          .where((EngineHealthExtension extension) => extension.owns(item))
          .firstOrNull;
}
