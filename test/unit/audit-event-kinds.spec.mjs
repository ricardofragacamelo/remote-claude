import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
/** @param {string} path a file of the repository, from its root */
const read = (path) => readFileSync(`${ROOT}${path}`, 'utf8');

/** The kinds the domain records: the literals of `AUDIT_EVENT_KINDS`. */
function domainKinds() {
  const source = read('backend/src/domain/audit/value-objects/audit-event-kind.value-object.ts');
  const list = /AUDIT_EVENT_KINDS\s*=\s*\[([\s\S]*?)\]/.exec(source)?.[1] ?? '';
  return [...list.matchAll(/'([^']+)'/g)].map((match) => match[1]).sort();
}

/** The kinds the screen explains: the keys of `EVENT_KINDS`. */
function explainedKinds() {
  const source = read('web/src/features/audit/lib/event-kinds.ts');
  return [...source.matchAll(/^\s+'([a-zA-Z.]+)': kind\(/gm)].map((match) => match[1]).sort();
}

/**
 * Every kind of fact the trail records is explained by the screen — a plan that adds a kind adds its
 * sentence in the same delivery (plan 14, B-06, B-26, S-05).
 */
describe('the facts of the account, recorded and explained', () => {
  it('reads the kinds of both sides', () => {
    expect(domainKinds().length).toBeGreaterThan(30);
    expect(explainedKinds().length).toBeGreaterThan(30);
  });

  it('explains every kind the domain records, and no kind it does not — S-05', () => {
    expect(explainedKinds()).toEqual(domainKinds());
  });
});
