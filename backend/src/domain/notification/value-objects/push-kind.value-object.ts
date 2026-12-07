/**
 * What a push is for.
 *
 * The second is the reason there is an enumeration at all: a provider has no way to take a
 * notification back, so **cancelling is itself a message** — a silent one the app acts on by
 * dismissing what it already showed. A notification for an action that no longer exists is the
 * fastest way to teach somebody to ignore this app's notifications.
 *
 * The third is about the phone itself: it was approved, and may decide from now on (plan 17, F3).
 * The fourth too: its owner asked, from the devices screen, whether notifications reach it at all
 * (plan 17, D-06) — sent only on that request, and only to an app that knows the kind.
 */
export const PUSH_KINDS = [
  'permissionRequested',
  'permissionResolved',
  'deviceApproved',
  'test',
  'budgetAlert',
  // A decision of the box waits (plan 31, B-10) — and its silent withdrawal once it closed.
  'decision',
  'decisionResolved',
  // A run of a workflow asked for a notice (`notifyOn`, plan 32, B-24): its name and counts only.
  'workflowRun',
] as const;

export type PushKind = (typeof PUSH_KINDS)[number];
