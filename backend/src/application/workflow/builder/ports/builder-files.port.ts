/** A file of the folder, as a request of the assistant carries it — or why it does not. */
export type BuilderFileReading =
  | { readonly kind: 'read'; readonly text: string; readonly bytes: number }
  | { readonly kind: 'refused'; readonly refusal: 'tooLarge' | 'outside' | 'notText' | 'missing' };

/**
 * The files of a folder, as the assistant attaches them (plan 41, B-04): through the `files` module —
 * its allowlist, its fence on the real path and the open descriptor, its rule of what is text.
 */
export interface BuilderFiles {
  /**
   * The text of [path], relative to [workspace]. What the folder refuses is answered, not thrown;
   * anything else — the disk failing — is thrown as it is.
   */
  read(userId: string, workspace: string, path: string): Promise<BuilderFileReading>;
}
