import type {
  WorkflowDefinition,
  WorkflowStep,
} from '../value-objects/workflow-definition.value-object';
import type { WorkflowIssue } from '../value-objects/workflow-issue.value-object';
import { contentWithoutOptIn } from './delivery-content';
import { bodyYieldsJson } from './webhook-body';

/**
 * A destination of the `webhooks:` section of the allowlist, as the validation and the caller match
 * a `url` against it (plan 37, B-08, B-09): the origin exactly, the path under the prefix. Never its
 * headers — those stay where the call is made.
 */
export interface WebhookTarget {
  readonly label: string;
  /** `scheme://host[:port]`, as `URL.origin` writes it. */
  readonly origin: string;
  readonly pathPrefix: string;
}

/** A `url` matched: the entry, and the address as the call sends it — no fragment. */
export interface WebhookMatch<T extends WebhookTarget> {
  readonly target: T;
  readonly url: URL;
}

/** The path of [url], decoded — `null` when it hides a `..`, a `\` or a `/` behind its encoding. */
function plainPath(url: URL): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(url.pathname);
  } catch {
    return null;
  }
  const encodedSlash = /%2f|%5c/i.test(url.pathname);
  const dots = decoded.split('/').some((part) => part === '..' || part === '.');
  return encodedSlash || dots || decoded.includes('\\') ? null : decoded;
}

/** Whether [path] is [prefix] or under it — `/hooks` holds `/hooks/x`, never `/hooksevil`. */
function under(path: string, prefix: string): boolean {
  if (prefix.endsWith('/')) {
    return path.startsWith(prefix);
  }
  return path === prefix || path.startsWith(`${prefix}/`);
}

/**
 * The entry of [targets] [text] is inside (plan 37, B-09, S-49): its origin exactly — scheme, host
 * and port —, its path under the prefix once `..` and percent-encoding are resolved; the longest
 * prefix wins. `null` for an address that is not one, carries a user, or matches no entry.
 */
export function matchWebhook<T extends WebhookTarget>(
  text: string,
  targets: readonly T[],
): WebhookMatch<T> | null {
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  const path = plainPath(url);
  if (path === null || url.username !== '' || url.password !== '') {
    return null;
  }
  url.hash = '';
  const found = targets
    .filter((target) => target.origin === url.origin && under(path, target.pathPrefix))
    .sort((a, b) => b.pathPrefix.length - a.pathPrefix.length)[0];
  return found === undefined ? null : { target: found, url };
}

/** The names of every `webhook.call` of [definition], inside loops too — whose `body` is content. */
export function webhookStepsOf(definition: Pick<WorkflowDefinition, 'steps'>): ReadonlySet<string> {
  const names = new Set<string>();
  const walk = (steps: ReadonlyMap<string, WorkflowStep>): void => {
    for (const step of steps.values()) {
      if (step.action === 'webhook.call') {
        names.add(step.name);
      }
      if (step.children !== null) {
        walk(step.children);
      }
    }
  };
  walk(definition.steps);
  return names;
}

/** `method` of a `webhook.call`, as written — `POST` when absent. */
export function methodOf(step: WorkflowStep): 'POST' | 'PUT' {
  return step.fields['method'] === 'PUT' ? 'PUT' : 'POST';
}

/**
 * The rules of a `webhook.call` the schema cannot check (plan 37, B-10): the `url` inside an entry the
 * owner may use (`webhookNotAllowed`, S-59), a `body` that yields JSON (`webhookBodyNotJson`, S-60),
 * and no content in it without `includeContent: true` (S-61). The `method` is the schema's
 * (`POST`·`PUT`). With no snapshot of the allowlist, no entry — never every one.
 */
export function checkWebhookStep(
  step: WorkflowStep,
  targets: readonly WebhookTarget[] | undefined,
): readonly WorkflowIssue[] {
  const issues: WorkflowIssue[] = [];
  const url = step.fields['url'];
  if (typeof url === 'string' && matchWebhook(url, targets ?? []) === null) {
    issues.push({
      path: [...step.path, 'url'],
      messageKey: 'workflow.error.webhookNotAllowed',
      params: { url },
    });
  }
  const body = step.fields['body'];
  if (typeof body === 'string' && !bodyYieldsJson(body)) {
    issues.push({
      path: [...step.path, 'body'],
      messageKey: 'workflow.error.webhookBodyNotJson',
      params: {},
    });
  }
  return [...issues, ...contentWithoutOptIn(step, ['body'])];
}
