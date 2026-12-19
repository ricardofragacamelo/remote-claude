/**
 * The facts the trail records that are **not** a tool invocation.
 *
 * Registering, approving and revoking a device are security decisions of the same weight as
 * authorising a command, and `08-authentication` puts them in the trail for that reason. So are
 * granting and revoking a permission rule: a rule is an authorisation given in advance, and "who
 * allowed this to run without asking, and when did they stop" has to be answerable from the trail.
 * So is shortening or extending one's validity (plan 15, B-12), and exporting or importing a set of
 * them (plan 15, B-18): the second is the set of things the agent may do on this machine without
 * asking, leaving — knowing when is cheap and the file carries no secret of its own. A restored rule
 * is a fresh `permission.ruleGranted` with `restoredFrom` in `details`, not a kind of its own.
 *
 * So is picking a conversation up again: a resume hands whoever asks the context of everything said
 * before, and a fork of one begun in the editor gives it a second life under a new id.
 *
 * And so is an undo: it changes files on the user's disk, and a change to the disk that leaves no
 * trace is exactly what the trail exists to prevent.
 *
 * And so is a person writing to the disk from the web: creating, saving, moving, copying and
 * deleting files of the open folder. A human editing over the agent's work is a new actor on the same
 * machine, and "who changed this file?" has to have an answer — recorded **before** the disk, with
 * paths, sizes and hashes, never the contents. `file.failed` points at a fact whose write the disk
 * then refused, so the trail never asserts a write that did not happen; `file.restored` is a version
 * of the local history written back — an ordinary write, recorded before the disk like the others
 * ([07 · D-02](../../../../../docs/plans/07-explorer-and-editor/decisions.md#d-02--a-escrita-humana-na-trilha)).
 * Downloading is a read, and it is here all the same: `file.downloaded` takes contents off the
 * machine, which is what the trail exists to tell — recorded before the first byte (07 · F7).
 *
 * And so is changing how a coding agent works on this machine (plan 13): a default, an MCP server — a
 * program that runs with the user's credentials whenever a session opens —, an approval of a
 * repository's `.mcp.json`, a plugin, and switching on the skills of the user or of the system. Each
 * widens what runs before anybody is asked, and is recorded **before** the effect, with the command
 * or address in full and only the **names** of variables, never a value. Testing a server is here
 * too: it runs the command.
 *
 * No kind names an engine (plan 28, D-10): the core's follow their module — `agentSettings.*`,
 * `mcp.*` — and what only one engine's extension does is `engine.*`, with the engine in `details`.
 *
 * And so is a terminal (plan 12, D-03): opening one hands a shell to whoever asked, outside every
 * question this product asks before an agent acts, so who opened it, from where, when it was taken
 * over by another window and when it ended — with how many bytes went each way, never which — is
 * recorded. Never a keystroke: the password typed into `sudo` would be one.
 *
 * And so is the owner renaming a device (plan 17, D-03): the label is what a person reads to tell
 * which phone they are approving or revoking, so "who called it that, and what was it called
 * before" has an answer — `device.renamed`, with the label before and after in `details`. And so
 * is a test notification sent to it on the owner's request (plan 17, D-06): "why did my phone ring
 * at 3 a.m.?" — `device.pushTested`, with only the outcome in `details`.
 *
 * And so are two facts of the logs and diagnostics (plan 18, B-06): an operator raising the
 * backend's level in execution, or putting it back — `diagnostics.logLevelChanged`, from and to,
 * because the raised level has no deadline (D-06) and the trail is how it is never forgotten — and
 * an operator exporting a cut of the log — `diagnostics.logsExported`, the filter and the count,
 * never a line (D-07): it is the only way the log of every user leaves the machine. The active probe
 * of an engine is that engine's extension's `engine.diagnosticsProbed`, above.
 *
 * And so are the three changes of a budget (plan 16, D-13): creating, editing and deleting one is
 * changing a control over the sessions — a blocking budget refuses prompts — so who did it, when,
 * and what the limit was before and after is recorded, before the change takes effect —
 * `usage.budgetCreated`, `usage.budgetUpdated`, `usage.budgetDeleted`. A prompt refused by a budget
 * is not: it would repeat on every attempt, and it is a log line and a translated error instead.
 *
 * They do not fit `audit_entries`, which is shaped around one invocation — a session, a tool, an
 * input — so they get their own table in the same module rather than three nullable columns in
 * that one.
 */
export const AUDIT_EVENT_KINDS = [
  'device.registered',
  'device.approved',
  'device.revoked',
  'device.expired',
  'device.renamed',
  'device.pushTested',
  'permission.ruleGranted',
  'permission.ruleRevoked',
  'permission.ruleExpiryChanged',
  'permission.rulesExported',
  'permission.rulesImported',
  'session.resumed',
  'session.forked',
  'session.filesRewound',
  'file.created',
  'file.written',
  'file.moved',
  'file.copied',
  'file.deleted',
  'file.failed',
  'file.downloaded',
  'file.restored',
  'agentSettings.defaultsChanged',
  'mcp.serverAdded',
  'mcp.serverChanged',
  'mcp.serverRemoved',
  'mcp.serverToggled',
  'mcp.serverTested',
  'mcp.projectServerApproved',
  'mcp.projectServerRejected',
  'engine.pluginAdded',
  'engine.pluginUpdated',
  'engine.pluginToggled',
  'engine.pluginRemoved',
  'engine.skillSourceToggled',
  'engine.diagnosticsProbed',
  'terminal.opened',
  'terminal.attached',
  'terminal.closed',
  'diagnostics.logLevelChanged',
  'diagnostics.logsExported',
  'usage.budgetCreated',
  'usage.budgetUpdated',
  'usage.budgetDeleted',
  // An export of the trail is a fact of it, written before the first byte (plan 14, D-14).
  'audit.exported',
  // A person answering a decision of the box (plan 31, B-06): who, from which device and address,
  // the options chosen — never a text.
  'decision.answered',
  // The workflows (plan 32, B-24): a version turned on and off, a run started by hand — who, from
  // where —, and a remediation applied to a run. Ids, names and counts; never a prompt or an input.
  'workflow.activated',
  'workflow.deactivated',
  'workflow.triggered',
  'workflow.remediated',
  // A run controlled by its owner (plan 32, B-29): paused, resumed, stopped, aborted, continued,
  // guided or given new limits — who, from where; never the text of a guidance.
  'workflow.controlled',
  // The exchange of workflows (plan 32, B-34): what went out, in what format, to where; what came in
  // and how it ended; and an import refused, with why — never the text of a workflow.
  'workflow.exported',
  'workflow.imported',
  'workflow.importRefused',
  // The exchange of runs (plan 33, ADR-028): which runs went out, the format and the size; a run that
  // came in, its origin id, counts and size — never a content.
  'workflow.run.exported',
  'workflow.run.imported',
  // A verification of a run (plan 34, B-13): the command, the folder, the exit code, the duration,
  // the rule that let it run and who granted it — never its output.
  'workflow.verified',
  // A commit a run made (plan 34, B-20): the branch, the sha, the batch, the folder — never the diff.
  'workflow.committed',
  // A question or a plan a workflow answers (plan 35, B-08): taken, answered, handed back to the
  // person — the name of the workflow, the run, the reason; never the question nor the answer.
  'permission.workflowClaimed',
  'permission.workflowAnswered',
  'permission.handedOver',
  // The workflow assistant of the editor (plan 38, B-11): a conversation opened, a proposal made —
  // valid or not, after how many rounds — and a conversation ended; never a request nor a text.
  'workflow.builderOpened',
  'workflow.builderProposed',
  'workflow.builderClosed',
  // The configuration of the installation on the screen (ADR-033): an operator storing a value of
  // a variable, or restoring the one of the environment; the variable, its class, before and after.
  // A secret is set by the environment alone, so it never reaches the trail.
  'installationSetting.changed',
  'installationSetting.reset',
  // The mail and the webhook of plan 37 (B-06, B-07): a test mail a user sent themselves, and every
  // delivery of a workflow — the channel, the run, the destination as a digest, the size and the
  // outcome. Never a subject, a body or an address.
  'mail.testSent',
  'workflow.delivered',
  // A time of a `schedule` that did not fire (plan 37, B-13): when, why, and how many others it
  // skipped with it — never run late (D-05).
  'workflow.scheduleMissed',
] as const;

export type AuditEventKind = (typeof AUDIT_EVENT_KINDS)[number];

/** Whether `value` is a kind this build knows. Used where a row is read back. */
export function isAuditEventKind(value: string): value is AuditEventKind {
  return (AUDIT_EVENT_KINDS as readonly string[]).includes(value);
}
