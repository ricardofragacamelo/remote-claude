import type {
  WebhookAllowlistSource,
  WebhookCaller,
  WebhookEntry,
  WebhookRequest,
  WebhookResult,
} from '@application/workflow';
import { WORKFLOW_OWNER } from '../builders/workflow.builder';

/** An entry of the `webhooks:` section, open to [users] — the owner of the workflows by default. */
export function webhookEntry(
  overrides: Partial<Omit<WebhookEntry, 'users'>> & { users?: readonly string[] } = {},
): WebhookEntry {
  return {
    label: overrides.label ?? 'CI',
    origin: overrides.origin ?? 'https://ci.example.com',
    pathPrefix: overrides.pathPrefix ?? '/hooks/',
    users: new Set(overrides.users ?? [WORKFLOW_OWNER, 'u1']),
    headers: overrides.headers ?? new Map(),
  };
}

/** The address the starter of `webhook.call` writes (plan 39), listed so a starter validates. */
export const STARTER_WEBHOOK = webhookEntry({
  label: 'Example',
  origin: 'https://example.com',
  pathPrefix: '/',
});

/** The `webhooks:` section as a test writes it; `entries` changed is the reload. */
export class FakeWebhookAllowlist implements WebhookAllowlistSource {
  constructor(public entries: readonly WebhookEntry[] = [webhookEntry(), STARTER_WEBHOOK]) {}

  webhooks(): readonly WebhookEntry[] {
    return this.entries;
  }
}

/**
 * The calls of `webhook.call` as a test drives them: the answers in order — `200` with `{"ok":1}` once
 * they run out —, an `Error` thrown where the test says. Every request is kept.
 */
export class FakeWebhookCaller implements WebhookCaller {
  readonly answers: (WebhookResult | Error)[] = [];
  readonly calls: WebhookRequest[] = [];

  call(request: WebhookRequest): Promise<WebhookResult> {
    this.calls.push(request);
    const answer = this.answers.shift() ?? answered(200, '{"ok":1}');
    return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer);
  }
}

/** An answer of the destination, through the entry `CI`. */
export function answered(status: number, body = '', location: string | null = null): WebhookResult {
  return { kind: 'answered', entry: 'CI', status, body, location, bytes: body.length };
}
