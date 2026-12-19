import {
  BadgeCheck,
  CircleHelp,
  Download,
  FileDown,
  FilePen,
  FilePlus,
  FileX,
  Gauge,
  History,
  Inbox,
  KeyRound,
  Mail,
  ListRestart,
  Plug,
  Puzzle,
  ScrollText,
  Send,
  Settings2,
  Smartphone,
  SquareTerminal,
  Undo2,
  Wallet,
  Workflow,
  Wrench,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

import type { AuditEventFact } from '@remote-claude/contracts';

/** Where a fact of the account leads (plan 14, B-26). */
export type EventLink = 'device' | 'rule' | 'conversation' | 'files' | 'folder' | 'none';

/** How a kind of fact is explained: its icon, its sentence and where it leads. */
export interface EventKind {
  readonly icon: LucideIcon;
  /** A key of `audit.eventKind.*` — `{{subject}}` is the label of the fact, `{{agent}}` its engine. */
  readonly sentence: string;
  readonly link: EventLink;
}

const kind = (icon: LucideIcon, sentence: string, link: EventLink = 'none'): EventKind => ({
  icon,
  sentence,
  link,
});

/**
 * Every kind of fact this build explains (plan 14, B-06, B-26) — written as literals, so the orphan
 * check sees each sentence, and so the root test that compares this list with `AUDIT_EVENT_KINDS` of the
 * domain fails the kind another plan adds without explaining it (S-05).
 */
export const EVENT_KINDS: ReadonlyMap<string, EventKind> = new Map(
  Object.entries({
    'device.registered': kind(Smartphone, 'audit.eventKind.deviceRegistered', 'device'),
    'device.approved': kind(BadgeCheck, 'audit.eventKind.deviceApproved', 'device'),
    'device.revoked': kind(Smartphone, 'audit.eventKind.deviceRevoked', 'device'),
    'device.expired': kind(Smartphone, 'audit.eventKind.deviceExpired', 'device'),
    'device.renamed': kind(Smartphone, 'audit.eventKind.deviceRenamed', 'device'),
    'device.pushTested': kind(Smartphone, 'audit.eventKind.devicePushTested', 'device'),
    'permission.ruleGranted': kind(KeyRound, 'audit.eventKind.ruleGranted', 'rule'),
    'permission.ruleRevoked': kind(KeyRound, 'audit.eventKind.ruleRevoked', 'rule'),
    'permission.ruleExpiryChanged': kind(KeyRound, 'audit.eventKind.ruleExpiryChanged', 'rule'),
    'permission.rulesExported': kind(Download, 'audit.eventKind.rulesExported'),
    'permission.rulesImported': kind(KeyRound, 'audit.eventKind.rulesImported'),
    'session.resumed': kind(History, 'audit.eventKind.sessionResumed', 'conversation'),
    'session.forked': kind(History, 'audit.eventKind.sessionForked', 'conversation'),
    'session.filesRewound': kind(Undo2, 'audit.eventKind.filesRewound', 'files'),
    'file.created': kind(FilePlus, 'audit.eventKind.fileCreated', 'folder'),
    'file.written': kind(FilePen, 'audit.eventKind.fileWritten', 'folder'),
    'file.moved': kind(FilePen, 'audit.eventKind.fileMoved', 'folder'),
    'file.copied': kind(FilePlus, 'audit.eventKind.fileCopied', 'folder'),
    'file.deleted': kind(FileX, 'audit.eventKind.fileDeleted', 'folder'),
    'file.failed': kind(FileX, 'audit.eventKind.fileFailed', 'folder'),
    'file.downloaded': kind(FileDown, 'audit.eventKind.fileDownloaded', 'folder'),
    'file.restored': kind(ListRestart, 'audit.eventKind.fileRestored', 'folder'),
    'agentSettings.defaultsChanged': kind(Settings2, 'audit.eventKind.defaultsChanged'),
    'mcp.serverAdded': kind(Plug, 'audit.eventKind.mcpServerAdded'),
    'mcp.serverChanged': kind(Plug, 'audit.eventKind.mcpServerChanged'),
    'mcp.serverRemoved': kind(Plug, 'audit.eventKind.mcpServerRemoved'),
    'mcp.serverToggled': kind(Plug, 'audit.eventKind.mcpServerToggled'),
    'mcp.serverTested': kind(Plug, 'audit.eventKind.mcpServerTested'),
    'mcp.projectServerApproved': kind(Plug, 'audit.eventKind.mcpProjectServerApproved'),
    'mcp.projectServerRejected': kind(Plug, 'audit.eventKind.mcpProjectServerRejected'),
    'engine.pluginAdded': kind(Puzzle, 'audit.eventKind.pluginAdded'),
    'engine.pluginUpdated': kind(Puzzle, 'audit.eventKind.pluginUpdated'),
    'engine.pluginToggled': kind(Puzzle, 'audit.eventKind.pluginToggled'),
    'engine.pluginRemoved': kind(Puzzle, 'audit.eventKind.pluginRemoved'),
    'engine.skillSourceToggled': kind(Puzzle, 'audit.eventKind.skillSourceToggled'),
    'engine.diagnosticsProbed': kind(Gauge, 'audit.eventKind.diagnosticsProbed'),
    'terminal.opened': kind(SquareTerminal, 'audit.eventKind.terminalOpened', 'folder'),
    'terminal.attached': kind(SquareTerminal, 'audit.eventKind.terminalAttached', 'folder'),
    'terminal.closed': kind(SquareTerminal, 'audit.eventKind.terminalClosed', 'folder'),
    'diagnostics.logLevelChanged': kind(Gauge, 'audit.eventKind.logLevelChanged'),
    'diagnostics.logsExported': kind(Download, 'audit.eventKind.logsExported'),
    'usage.budgetCreated': kind(Wallet, 'audit.eventKind.budgetCreated'),
    'usage.budgetUpdated': kind(Wallet, 'audit.eventKind.budgetUpdated'),
    'usage.budgetDeleted': kind(Wallet, 'audit.eventKind.budgetDeleted'),
    'audit.exported': kind(ScrollText, 'audit.eventKind.exported'),
    'decision.answered': kind(Inbox, 'audit.eventKind.decisionAnswered'),
    'workflow.activated': kind(Workflow, 'audit.eventKind.workflowActivated'),
    'workflow.deactivated': kind(Workflow, 'audit.eventKind.workflowDeactivated'),
    'workflow.triggered': kind(Workflow, 'audit.eventKind.workflowTriggered'),
    'workflow.remediated': kind(Wrench, 'audit.eventKind.workflowRemediated'),
    'workflow.controlled': kind(Workflow, 'audit.eventKind.workflowControlled'),
    'workflow.exported': kind(Workflow, 'audit.eventKind.workflowExported'),
    'workflow.imported': kind(Workflow, 'audit.eventKind.workflowImported'),
    'workflow.importRefused': kind(Workflow, 'audit.eventKind.workflowImportRefused'),
    'workflow.run.exported': kind(Workflow, 'audit.eventKind.workflowRunExported'),
    'workflow.run.imported': kind(Workflow, 'audit.eventKind.workflowRunImported'),
    'workflow.verified': kind(Workflow, 'audit.eventKind.workflowVerified'),
    'workflow.committed': kind(Workflow, 'audit.eventKind.workflowCommitted'),
    // A question or a plan a workflow answers (plan 35, B-08): taken, answered, handed back.
    'permission.workflowClaimed': kind(Workflow, 'audit.eventKind.permissionWorkflowClaimed'),
    'permission.workflowAnswered': kind(Workflow, 'audit.eventKind.permissionWorkflowAnswered'),
    'permission.handedOver': kind(Inbox, 'audit.eventKind.permissionHandedOver'),
    // The workflow assistant of the editor (plan 38, B-11): opened, proposed, ended.
    'workflow.builderOpened': kind(Workflow, 'audit.eventKind.workflowBuilderOpened'),
    'workflow.builderProposed': kind(Workflow, 'audit.eventKind.workflowBuilderProposed'),
    'workflow.builderClosed': kind(Workflow, 'audit.eventKind.workflowBuilderClosed'),
    'installationSetting.changed': kind(Settings2, 'audit.eventKind.installationSettingChanged'),
    'installationSetting.reset': kind(Settings2, 'audit.eventKind.installationSettingReset'),
    // The mail and the webhook of plan 37 (B-06, B-07): a test mail, and a workflow's delivery.
    'mail.testSent': kind(Mail, 'audit.eventKind.mailTestSent'),
    'workflow.delivered': kind(Send, 'audit.eventKind.workflowDelivered'),
    // A time of a schedule that did not fire (plan 37, B-13): skipped and recorded, never run late.
    'workflow.scheduleMissed': kind(History, 'audit.eventKind.workflowScheduleMissed'),
  }),
);

/** What a kind this build does not know becomes: its raw name, and "this version cannot explain it" (S-116). */
export const UNKNOWN_KIND: EventKind = kind(CircleHelp, 'audit.eventKind.unknown');

export function eventKindOf(name: string): EventKind {
  return EVENT_KINDS.get(name) ?? UNKNOWN_KIND;
}

/** How many files an undo lists before "and N more" (S-117). */
export const FILES_SHOWN = 5;

/** What an undo did to a file: put it back, delete it, keep it (changed by hand), or nothing. */
export type FileFate = 'restore' | 'delete' | 'preserve' | 'unchanged';

/** The fate of one file of an undo, as `session.filesRewound` records it. */
function fateOf(file: { readonly outcome?: unknown; readonly action?: unknown }): FileFate {
  if (file.outcome === 'revert') {
    return file.action === 'delete' ? 'delete' : 'restore';
  }
  return file.outcome === 'preserve' ? 'preserve' : 'unchanged';
}

/** The files an undo touched, with what happened to each — the first few, and how many more (S-117). */
export function filesOf(event: AuditEventFact): {
  readonly shown: readonly { readonly path: string; readonly fate: FileFate }[];
  readonly more: number;
} {
  const raw = event.details?.['files'];
  const files = (Array.isArray(raw) ? raw : []).flatMap((file: unknown) => {
    const entry = file as { path?: unknown; outcome?: unknown; action?: unknown };
    return typeof entry.path === 'string' ? [{ path: entry.path, fate: fateOf(entry) }] : [];
  });
  return { shown: files.slice(0, FILES_SHOWN), more: Math.max(0, files.length - FILES_SHOWN) };
}

/** The sentence of each fate — literals, for the orphan check. */
export const FILE_FATE_KEYS: Readonly<Record<FileFate, string>> = {
  restore: 'audit.eventFile.restore',
  delete: 'audit.eventFile.delete',
  preserve: 'audit.eventFile.preserve',
  unchanged: 'audit.eventFile.unchanged',
};

/** The engine a fact of an extension was of — the `{{agent}}` of its sentence. */
export function engineOf(event: AuditEventFact): string | undefined {
  const engine = event.details?.['engine'];
  return typeof engine === 'string' ? engine : undefined;
}
