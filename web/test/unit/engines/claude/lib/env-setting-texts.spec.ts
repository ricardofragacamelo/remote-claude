import { describe, expect, it } from 'vitest';

import { claudeEnvText } from '@/engines/claude/lib/env-setting-texts';
import { createI18n } from '@/shared/i18n';

const en = createI18n('en').t;
const pt = createI18n('pt-BR').t;

describe("the texts of Claude's own variables — ADR-033", () => {
  it.each([
    ['name', 'engines.claude.envName.sessionDefaultModel'],
    ['help', 'engines.claude.envHelp.sessionDefaultModel'],
    ['impact', 'engines.claude.envImpact.sessionDefaultModel'],
  ] as const)('reads the %s of a variable from its own namespace', (field, key) => {
    const text = claudeEnvText(field, 'sessionDefaultModel', en);
    expect(text).toBe(en(key));
    expect(text).not.toBe(key);
  });

  it.each([
    ['group', 'engines.claude.envGroup.claudeCli'],
    ['groupHelp', 'engines.claude.envGroupHelp.claudeCli'],
  ] as const)('reads the %s of its own group', (field, key) => {
    expect(claudeEnvText(field, 'claudeCli', en)).toBe(en(key));
    expect(claudeEnvText(field, 'claudeCli', pt)).toBe(pt(key));
    expect(claudeEnvText(field, 'claudeCli', pt)).not.toBe(key);
  });
});
