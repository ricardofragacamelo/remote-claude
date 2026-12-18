import { z } from 'zod';

/**
 * The workspace allowlist file, as a schema — the one both readers of the file validate against.
 *
 * The backend reads it at boot and on `SIGHUP`; `pnpm allowlist` writes it. One schema and not two:
 * two copies would drift, and the day they did the script would write a file the backend refuses
 * to boot on — or, worse, accept one the backend reads differently
 * ([06 · D-09](../../../docs/plans/06-workbench/decisions.md#d-09--onde-mora-a-cópia-local-da-allowlist-e-como-o-boot-a-escolhe)).
 *
 * This file imports nothing but zod, and nothing relative, on purpose: the script is plain `.mjs`
 * run by Node, which strips the types of this file and would not resolve an extensionless import.
 *
 * It is the one piece of configuration that does **not** live in an environment variable, and the
 * exception is declared: this list is the first line of defence of the product, it grows with a
 * comment per root and with the owner of each root, and changing it has to mean touching the disk
 * of the machine. See docs/plans/01-live-session/decisions.md#d-02 and
 * docs/architecture/shared/07-repository-layout.md#configuração-e-segredo.
 */
export const workspaceRootSchema = z.object({
  /** Absolute path of the root. Relative is refused by the loader, not normalised. */
  path: z.string().min(1),
  /** What the UI calls it. */
  label: z.string().min(1),
  /** OIDC subjects allowed to reach it. A root nobody may use is a typo, not a configuration. */
  users: z.array(z.string().min(1)).min(1),
});

/**
 * One source a declared marketplace's catalogue is cloned from (plan 13, B-47; D-15). `git` is the
 * only kind the file may declare — not because another kind is refused at install time (that is a
 * marketplace *entry* inside the catalogue, a different document read at install time, never at
 * boot), but because this is the one source the backend actually clones, and a schema that accepted
 * a shape nothing reads would be a line in this file that lies about what adding it does.
 */
export const workspaceMarketplaceSourceSchema = z
  .object({
    type: z.literal('git'),
    /** Cloned read-only, over `git`'s own protocols — never a shell string (plan 13, B-20, B-47). */
    url: z.string().min(1),
  })
  .strict();

export const workspaceMarketplaceSchema = z
  .object({
    /** The same universal name shape every identifier of this product uses (plan 13, B-18, B-27). */
    name: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
    source: workspaceMarketplaceSourceSchema,
  })
  .strict();

/**
 * Who may open the integrated terminal (plan 12, D-08). Absent, or `users: []`, is "disabled for
 * everyone" — the one section of this file where an empty list is not a typo, because it is the
 * default every installation starts from: a shell outside `canUseTool`, the allowlist and the
 * per-command trail is an exception the owner of the machine opts into, never a feature a root's
 * mere presence turns on. `.strict()` so a renamed or misspelled key fails the boot instead of being
 * silently ignored, the one way this section could look enabled while doing nothing.
 */
export const workspaceTerminalSchema = z
  .object({
    /** OIDC subjects the terminal is open to. Unlike a root's `users`, empty is valid. */
    users: z.array(z.string().min(1)),
  })
  .strict();

/** A header name: an HTTP token (RFC 9110 §5.6.2), short. */
const HEADER_NAME = /^[!#$%&'*+.^_`|~0-9A-Za-z-]{1,100}$/;

/**
 * The headers the backend writes itself on every webhook call, or that change how the request is
 * framed: an entry never sets them — one that did would either be overwritten in silence or let the
 * file reshape the request (plan 37, D-41).
 */
const RESERVED_HEADERS: ReadonlySet<string> = new Set([
  'host',
  'content-type',
  'content-length',
  'transfer-encoding',
  'connection',
  'keep-alive',
  'upgrade',
  'te',
  'trailer',
  'expect',
  'proxy-connection',
  'idempotency-key',
]);

/** The names that mean this machine — the only hosts `http` is accepted for (plan 37, D-10). */
export function isLoopbackHost(hostname: string): boolean {
  return (
    hostname === 'localhost' ||
    hostname === '[::1]' ||
    /^127\.(?:\d{1,3})\.(?:\d{1,3})\.(?:\d{1,3})$/.test(hostname)
  );
}

/** What is wrong with an `origin`, or `null`: `scheme://host[:port]` exactly, `https` off loopback. */
function originProblem(text: string): string | null {
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return 'must be an address like https://host[:port]';
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    return 'must be https, or http on loopback';
  }
  if (url.protocol === 'http:' && !isLoopbackHost(url.hostname)) {
    return 'http is accepted only for a loopback host (localhost, 127.x.x.x, [::1]); use https';
  }
  if (url.origin !== text) {
    return `must be the origin alone, written ${url.origin} — no path, no query, no user`;
  }
  return null;
}

/** What is wrong with a `pathPrefix`, or `null`: an absolute path with no `..`, no `%`, no `\`. */
function prefixProblem(text: string): string | null {
  if (!text.startsWith('/')) {
    return 'must start with /';
  }
  if (/[%\\?#]/.test(text) || text.split('/').some((part) => part === '..' || part === '.')) {
    return 'must be a plain path: no ., .., %, \\, ? or #';
  }
  return null;
}

/** A refinement that adds the problem [problemOf] finds in a text, when it finds one. */
function refusing(
  problemOf: (text: string) => string | null,
): (value: string, context: z.RefinementCtx) => void {
  return (value, context) => {
    const problem = problemOf(value);
    if (problem !== null) {
      context.addIssue({ code: 'custom', message: problem });
    }
  };
}

/** A header value: literal, or `{ file }` read when the call goes out — never at boot (D-09). */
export const webhookHeaderValueSchema = z.union([
  z
    .string()
    .max(8_192)
    .refine((value) => !/[\r\n\0]/.test(value), 'must not carry a line break'),
  z.object({ file: z.string().min(1) }).strict(),
]);

/**
 * One destination a `webhook.call` may reach (plan 37, B-08, D-09, D-10). `.strict()`: `private`, which
 * D-10 took out of the format, is refused as an unknown key — listing the destination is the whole
 * permission. `users: []` is nobody; a missing `users` is refused, the typo it almost always is (D-37).
 */
export const workspaceWebhookSchema = z
  .object({
    label: z.string().min(1).max(120),
    origin: z.string().max(300).superRefine(refusing(originProblem)),
    pathPrefix: z.string().max(1_000).superRefine(refusing(prefixProblem)),
    users: z.array(z.string().min(1)),
    headers: z
      .record(
        z.string().regex(HEADER_NAME, 'must be an HTTP header name'),
        webhookHeaderValueSchema,
      )
      .optional()
      .superRefine((headers, context) => {
        const names = Object.keys(headers ?? {}).map((name) => name.toLowerCase());
        if (names.length > 20) {
          context.addIssue({ code: 'custom', message: 'at most 20 headers' });
        }
        for (const name of names) {
          if (RESERVED_HEADERS.has(name)) {
            context.addIssue({ code: 'custom', message: `${name} is set by the backend itself` });
          }
        }
        if (new Set(names).size !== names.length) {
          context.addIssue({ code: 'custom', message: 'a header is named twice' });
        }
      }),
  })
  .strict();

export const workspaceAllowlistSchema = z.object({
  roots: z.array(workspaceRootSchema).min(1),
  /**
   * Plugin marketplaces the backend may download from (plan 13, B-47; D-15). Absent — not an empty
   * array, the field itself missing — is the feature switched off: no line in this file to maintain
   * for an installation that never wants it. A present-but-invalid section still fails the boot, the
   * same as a malformed root.
   */
  marketplaces: z.array(workspaceMarketplaceSchema).optional(),
  terminal: workspaceTerminalSchema.optional(),
  /**
   * The destinations a workflow's `webhook.call` may reach (plan 37, B-08, D-09). Absent is none. A
   * present-but-invalid entry fails the boot — or the reload — like a malformed root.
   */
  webhooks: z.array(workspaceWebhookSchema).max(200).optional(),
});

/** The file, as it is written. */
export type RawWorkspaceAllowlist = z.infer<typeof workspaceAllowlistSchema>;

/** One root, as it is written. */
export type RawWorkspaceRoot = z.infer<typeof workspaceRootSchema>;

/** One declared marketplace, as it is written. */
export type RawWorkspaceMarketplace = z.infer<typeof workspaceMarketplaceSchema>;

/** The `terminal` section, as it is written. */
export type RawWorkspaceTerminal = z.infer<typeof workspaceTerminalSchema>;

/** One entry of the `webhooks` section, as it is written. */
export type RawWorkspaceWebhook = z.infer<typeof workspaceWebhookSchema>;
