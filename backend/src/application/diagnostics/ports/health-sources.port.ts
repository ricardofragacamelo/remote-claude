/**
 * What the checks of the core read from the modules that own it (plan 18, B-25), each through a
 * port of its own declared here — the consumer's ports, as backend/03 asks: no check imports the
 * inside of another module.
 */

/** The migrations the code knows, and the ones the database recorded. */
export interface MigrationLedger {
  read(): Promise<{ readonly known: readonly string[]; readonly applied: readonly string[] }>;
}

/** One root of the allowlist, and whether it still is a directory on the disk. */
export interface InspectedRoot {
  readonly path: string;
  /** The subjects the file declares it for. */
  readonly users: readonly string[];
  readonly present: boolean;
}

/** The allowlist file read again now, and the roots the backend runs with. */
export type AllowlistInspection =
  | { readonly readable: true; readonly roots: readonly InspectedRoot[] }
  | {
      readonly readable: false;
      readonly roots: readonly InspectedRoot[];
      /** What the file got wrong, as the loader says it — the operator's to read. */
      readonly problems: readonly string[];
    };

export interface AllowlistInspector {
  inspect(): Promise<AllowlistInspection>;
}
export const ALLOWLIST_INSPECTOR = Symbol('AllowlistInspector');

/** The sessions held, and the ceiling derived from the RAM (plan 05, D-01). */
export interface SessionCensus {
  readonly capacity: number;
  /** How many count against the ceiling now, the ones starting included. */
  size(): number;
  /** The subject of each session listed, one per session. */
  owners(): readonly string[];
  /** The RSS one session is assumed to take, in bytes. */
  readonly perSessionBytes: number;
}
export const SESSION_CENSUS = Symbol('SessionCensus');

/** The sockets open to the gateway. */
export interface GatewayCensus {
  census(): {
    readonly connections: number;
    readonly authenticated: number;
    readonly attachedSessions: number;
  };
}
export const GATEWAY_CENSUS = Symbol('GatewayCensus');

/** Whether the identity provider answers now — never its name. */
export interface IdentityProbe {
  probe(): Promise<{
    readonly reachable: boolean;
    readonly issuer: string;
    /** How long ago the signing keys were read, in ms — `null` before the first token. */
    readonly keysAgeMs: number | null;
  }>;
}
export const IDENTITY_PROBE = Symbol('IdentityProbe');

/** Whether the push credential is there and reads (plan 17, D-05). */
export interface PushConfiguration {
  isConfigured(): Promise<boolean>;
}

/**
 * Where the mail stands (plan 37, B-07): no server set (`off`), set with a password that reads — or
 * no login — (`ready`), or set with a password file missing or unreadable. Read without connecting.
 */
export interface MailConfiguration {
  readiness(): Promise<'off' | 'ready' | 'passwordUnreadable'>;
}

/** How much room is left on the disk of a directory. */
export interface DiskSpace {
  of(directory: string): Promise<{ readonly freeBytes: number; readonly totalBytes: number }>;
}

/** The retention job of the audit trail, as the last run left it. */
export interface AuditPurgeStatus {
  status(): {
    readonly enabled: boolean;
    readonly last: { readonly at: Date; readonly failed: boolean } | null;
  };
}
export const AUDIT_PURGE_STATUS = Symbol('AuditPurgeStatus');

/** The lines the tee of the logger could not hand to the buffer (S-24). */
export interface LogTeeFailures {
  readonly failures: number;
}

/** The runs of the workflows in the engine's hands, and what the admission refused (plan 32, B-24). */
export interface WorkflowCensus {
  census(): Promise<{
    /** The owner and the state of each active run. */
    readonly active: readonly { readonly userId: string; readonly status: string }[];
    /** The triggers refused since the backend started, by reason. */
    readonly discards: Readonly<Record<string, number>>;
    /** The newest refusals. */
    readonly recent: readonly {
      readonly workflowId: string;
      readonly reason: string;
      readonly at: string;
    }[];
    /** The imports of workflows refused lately, newest first — whose, from where, why (B-34). */
    readonly refusedImports: readonly {
      readonly userId: string;
      readonly from: string;
      readonly reason: string;
      /** The size of the file — an import of runs says it (plan 33, B-18). */
      readonly bytes?: number;
      readonly at: string;
    }[];
    /**
     * The conversations parked waiting for a person (plan 34, B-26, S-160): whose, which run and
     * batch, since when, what they wait for. Absent where nothing parks.
     */
    readonly parked?: readonly {
      readonly userId: string;
      readonly runId: string;
      readonly item: number | null;
      readonly since: string;
      readonly kind: string;
    }[];
  }>;
}
export const WORKFLOW_CENSUS = Symbol('WorkflowCensus');
