import { describe, expect, it } from 'vitest';

import { hasCapability } from '@domain/engine';
import { CLAUDE_CAPABILITIES } from '@adapter/outbound/engines/claude/claude-capabilities';

describe('what a session of Claude can do', () => {
  it('gives back a structured output — the outputFormat of query(), plan 32, S-06', () => {
    expect(CLAUDE_CAPABILITIES.structuredOutput).toBe(true);
    expect(hasCapability(CLAUDE_CAPABILITIES, 'structuredOutput')).toBe(true);
  });
});
