import { describe, expect, it } from 'vitest';

import { EngineRegistryWorkflowInstallation } from '@adapter/outbound/workflow/engine-registry.workflow-installation';
import { Re2PatternMatcher } from '@adapter/outbound/workflow/re2-pattern-matcher';
import { PLAN_32_AVAILABILITY } from '@application/workflow';
import type { EngineRegistry } from '@application/session';
import { ALL_CAPABILITIES } from '../../../../support/builders/session.builder';
import { BARE_CAPABILITIES, CEILINGS } from '../../../../support/workflow/workflows';

describe('what a workflow is checked against here — plan 32, B-09', () => {
  it('lists the engines of the registry with their capabilities, and its default', () => {
    const claude = { engine: { value: 'claude' }, capabilities: ALL_CAPABILITIES };
    const other = { engine: { value: 'other' }, capabilities: BARE_CAPABILITIES };
    const registry = { all: [claude, other], default: claude } as unknown as EngineRegistry;
    const matcher = new Re2PatternMatcher();
    const installation = new EngineRegistryWorkflowInstallation(
      registry,
      CEILINGS,
      '/home/x',
      PLAN_32_AVAILABILITY,
      matcher,
    );

    expect(installation.engines()).toEqual(
      new Map([
        ['claude', ALL_CAPABILITIES],
        ['other', BARE_CAPABILITIES],
      ]),
    );
    expect(installation.defaultEngine()).toBe('claude');
    expect(installation.availability()).toBe(PLAN_32_AVAILABILITY);
    expect(installation).toMatchObject({ ceilings: CEILINGS, home: '/home/x', matcher });
  });
});
