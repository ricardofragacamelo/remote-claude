/** What the session of an assistant conversation opens with (plan 38, B-06; D-13). */
export interface BuilderSessionOpening {
  readonly userId: string;
  /** The workflow it helps with — its origin, what the list of live sessions says (B-05); `null` for a new one. */
  readonly workflowId: string | null;
  /** The folder it reads — resolved like every session's, refused when not allowed (S-18). */
  readonly workspace: string;
  /** The agent it runs as — `null` for the installation's default. */
  readonly engine: string | null;
  /** A model of that agent's catalogue, or `null` for its defaults (S-20). */
  readonly model: string | null;
  /** A level of effort of the model, or `null` for the agent's defaults. */
  readonly effort: string | null;
  /** The JSON Schema of its answer — `{ reply, yaml }` (D-09). */
  readonly outputSchema: Readonly<Record<string, unknown>>;
}

/** The session an assistant conversation opened. */
export interface OpenedBuilderSession {
  readonly sessionId: string;
}

/**
 * The sessions of the workflow assistant (plan 38, B-06): opened read-only, with the policy that
 * asks nobody, the origin `builder` and a fixed output — through the `session` module's own use
 * cases, which `workflow` never imports ([backend/03 §Fronteiras]).
 */
export interface BuilderSessions {
  /**
   * Opens the session — nothing is prompted yet.
   *
   * @throws {import('@domain/engine').EngineCapabilityUnavailableError} the engine lacks
   *   `structuredOutput` or `readOnly` (D-14, S-19) — before anything is spawned
   * @throws whatever the session refused with: the folder, the model, the ceiling (S-18, S-20, S-21)
   */
  open(opening: BuilderSessionOpening): Promise<OpenedBuilderSession>;

  /** Sends [text] to [sessionId]. @throws when it is not live */
  prompt(sessionId: string, userId: string, text: string): Promise<void>;

  /** Stops the turn in course, if any. */
  interrupt(sessionId: string, userId: string): Promise<void>;

  /** Closes it; closing what is closed is done. */
  close(sessionId: string, userId: string): Promise<void>;
}

/** One model the assistant's sessions may run on — what the context lists (S-23). */
export interface BuilderModel {
  readonly value: string;
  readonly displayName: string;
}

/** The models of the engine, for the context and for the choice of the panel (plan 38, B-07). */
export interface BuilderModels {
  /**
   * The models of [engine] — the default one when `null` or absent — for [workspace], or `null` when
   * the engine did not answer (S-29).
   */
  list(
    userId: string,
    workspace: string,
    engine?: string | null,
  ): Promise<readonly BuilderModel[] | null>;
}
