/**
 * The notifications the notification centre may keep, and the parameters each one interpolates.
 *
 * A closed list, on purpose. The history lives on the server (06 · D-17) and it stores a
 * `messageKey` and `params` — nothing else — so the one thing standing between it and a store of
 * arbitrary text is that the key is one we know and the parameters are the ones that key takes. A
 * key the client made up, or a parameter smuggling a command line, is refused before anything is
 * written (plan 06, S-174).
 *
 * Every key here is one the web has to translate, and `pnpm i18n:check` proves it does: the keys
 * are written as `messageKey` entries, which is what the check reads the backend for. A notification
 * a later plan emits is added here, in the same change that adds its translation (06 · D-19).
 */
export const NOTIFICATION_CATALOGUE: readonly NotificationKind[] = [
  // A command of the palette or the File menu that failed with no place on the screen to say so.
  { messageKey: 'notification.command.failed', params: ['command', 'code'] },
  // The server refused to store the folder tabs; they stay open in this window.
  { messageKey: 'notification.tabs.saveFailed', params: ['code'] },
  // The connection to the machine was lost, and came back.
  { messageKey: 'notification.connection.lost', params: [] },
  { messageKey: 'notification.connection.restored', params: [] },
  // A folder with an open tab is no longer allowed.
  { messageKey: 'notification.folder.notAllowed', params: ['folder'] },
  // A delete the local history kept went without a question; the toast carries its Undo (07 · B-58).
  { messageKey: 'notification.files.deletedOne', params: ['name'] },
  { messageKey: 'notification.files.deletedMany', params: ['count'] },
  // A rejection of what a session changed went without a question; the toast carries its Undo
  // (08 · D-08).
  { messageKey: 'notification.changes.rejectedFile', params: ['name'] },
  { messageKey: 'notification.changes.rejectedHunk', params: ['name'] },
  // The agent asks something in a folder tab not on screen; the toast leads to it (08 · B-42).
  { messageKey: 'notification.permission.waiting', params: ['folder'] },
  // Once a day: active rules that expire within seven days (15 · D-18, B-25).
  { messageKey: 'notification.rules.expiringSoon', params: ['count'] },
  // Plan 16, B-27: a threshold of a usage budget crossed — the period, the threshold and the amounts.
  {
    messageKey: 'notification.usage.budgetAlert',
    params: ['period', 'threshold', 'spent', 'limit'],
  },
  // Plan 32, B-24: what a run of a workflow asked to be told of (`notifyOn`) — its name and how many
  // steps ran, never what a step said.
  { messageKey: 'notification.workflow.runStarted', params: ['workflow', 'steps'] },
  { messageKey: 'notification.workflow.runPaused', params: ['workflow', 'steps'] },
  { messageKey: 'notification.workflow.runStopped', params: ['workflow', 'steps'] },
  { messageKey: 'notification.workflow.runFinished', params: ['workflow', 'steps'] },
  { messageKey: 'notification.workflow.runFailed', params: ['workflow', 'steps'] },
  { messageKey: 'notification.workflow.budget80', params: ['workflow', 'steps'] },
  // Plan 34, B-09: a batch done or failed — by the label a person wrote, or by its number (D-07).
  { messageKey: 'notification.workflow.itemDone', params: ['workflow', 'steps', 'label'] },
  { messageKey: 'notification.workflow.itemDoneNumber', params: ['workflow', 'steps', 'number'] },
  { messageKey: 'notification.workflow.itemFailed', params: ['workflow', 'steps', 'label'] },
  { messageKey: 'notification.workflow.itemFailedNumber', params: ['workflow', 'steps', 'number'] },
  // The folder a `files.changed` watches went away; it is watched again when it is back (B-48).
  { messageKey: 'notification.workflow.watchLost', params: ['folder'] },
  // A time of a `schedule` that did not fire, by why (plan 37, B-13): the workflow, how many times.
  { messageKey: 'notification.workflow.scheduleMissed', params: ['workflow', 'times'] },
  { messageKey: 'notification.workflow.scheduleMissedBackendDown', params: ['workflow', 'times'] },
  { messageKey: 'notification.workflow.scheduleMissedConcurrency', params: ['workflow', 'times'] },
  { messageKey: 'notification.workflow.scheduleMissedPaused', params: ['workflow', 'times'] },
  { messageKey: 'notification.workflow.scheduleMissedRate', params: ['workflow', 'times'] },
  {
    messageKey: 'notification.workflow.scheduleMissedWorkspaceBusy',
    params: ['workflow', 'times'],
  },
  // What a `notify` step says, in its owner's own words (plan 32, B-28).
  { messageKey: 'notification.workflow.notify', params: ['workflow', 'message'] },
];

/** One kind of notification: its key, and the names of the parameters it interpolates. */
export interface NotificationKind {
  readonly messageKey: string;
  readonly params: readonly string[];
}

/** What a notification may interpolate: a short value, never a structure. */
export type NotificationParams = Readonly<Record<string, string | number | boolean>>;

/** The longest text a parameter may carry — a path or a code, never a paragraph. */
export const NOTIFICATION_PARAM_MAX_LENGTH = 512;

/** Why a notification was refused, one entry per problem, in the shape of a validation detail. */
export interface NotificationProblem {
  readonly field: string;
  readonly rule: 'notInCatalogue' | 'unexpected' | 'missing' | 'tooLong';
}

/**
 * Every problem a notification has against the catalogue; empty when it may be kept.
 *
 * The parameters have to be exactly the ones the key takes — an extra one is where content would
 * hide, and a missing one is a sentence that renders with a hole in it.
 *
 * @param catalogue the kinds admitted
 */
export function problemsOf(
  messageKey: string,
  params: NotificationParams,
  catalogue: readonly NotificationKind[] = NOTIFICATION_CATALOGUE,
): NotificationProblem[] {
  const kind = catalogue.find((candidate) => candidate.messageKey === messageKey);

  if (kind === undefined) {
    return [{ field: 'messageKey', rule: 'notInCatalogue' }];
  }

  const given = Object.keys(params);

  return [
    ...given
      .filter((name) => !kind.params.includes(name))
      .map((name) => ({ field: `params.${name}`, rule: 'unexpected' as const })),
    ...kind.params
      .filter((name) => !given.includes(name))
      .map((name) => ({ field: `params.${name}`, rule: 'missing' as const })),
    ...given
      .filter((name) => String(params[name]).length > NOTIFICATION_PARAM_MAX_LENGTH)
      .map((name) => ({ field: `params.${name}`, rule: 'tooLong' as const })),
  ];
}
