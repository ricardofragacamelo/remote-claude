/**
 * A request that a workflow may not take (plan 35, B-04): not a question nor a plan, already
 * settled, already taken, or already handed back to the person. Internal — it never reaches the API:
 * the caller is the permission module itself, and the request simply goes to the person.
 */
export class PermissionNotClaimableError extends Error {
  constructor(readonly requestId: string) {
    super(`permission request ${requestId} cannot be claimed by a workflow`);
    this.name = 'PermissionNotClaimableError';
  }
}

/**
 * A workflow answering a request it did not take — another workflow's, or one handed back to the
 * person (plan 35, S-26). Internal: the workflow's step fails with it, and nothing is settled.
 */
export class PermissionNotClaimedError extends Error {
  constructor(readonly requestId: string) {
    super(`permission request ${requestId} is not claimed by this workflow`);
    this.name = 'PermissionNotClaimedError';
  }
}
