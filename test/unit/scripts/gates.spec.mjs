import { describe, expect, it } from 'vitest';

import {
  COVERAGE_GATE_TIMEOUT_MS,
  E2E_GATE_TIMEOUT_MS,
  GATE_TIMEOUT_MS,
  INTEGRATION_GATE_TIMEOUT_MS,
  gatesFor,
  repositoryGates,
} from '../../../scripts/lib/gates.mjs';

describe('repositoryGates', () => {
  // S-71 — cheapest first, and always in the same order.
  it('runs the protocol’s order, cheapest first', () => {
    expect(repositoryGates(false).map((gate) => gate.name)).toEqual([
      'formatting',
      'lint',
      'types',
      'architecture',
      'duplication',
      'unit',
      'coverage',
    ]);
  });

  it('numbers the gates as the protocol numbers them', () => {
    expect(repositoryGates(true).map((gate) => gate.number)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11,
    ]);
  });

  // S-73 — `verify:full` covers the eleven gates, not a subset of them.
  it('adds the expensive half, and adds it after the cheap one', () => {
    expect(
      repositoryGates(true)
        .slice(7)
        .map((gate) => gate.name),
    ).toEqual(['integration', 'e2e', 'security', 'contracts, i18n and neutrality']);
  });

  it('the short list is a prefix of the long one — the same gates, not similar ones', () => {
    expect(repositoryGates(true).slice(0, 7)).toEqual(repositoryGates(false));
  });

  // Plan 25, D-28 — the coverage of four modules in a row outgrew the fifteen minutes of the others.
  // Plan 31, cycle 10 — so did the whole Playwright suite with the stack around it.
  // Plan 34, cycle 30 — and the integration suites with the app's widget tests.
  it('gives the coverage, integration and e2e gates ceilings of their own, and every other gate the common one', () => {
    /** @type {Record<string, number>} */
    const own = {
      coverage: COVERAGE_GATE_TIMEOUT_MS,
      integration: INTEGRATION_GATE_TIMEOUT_MS,
      e2e: E2E_GATE_TIMEOUT_MS,
    };
    for (const gate of repositoryGates(true)) {
      const ceiling = gate.timeoutMs ?? GATE_TIMEOUT_MS;
      expect(ceiling).toBe(own[gate.name] ?? GATE_TIMEOUT_MS);
    }
    expect(COVERAGE_GATE_TIMEOUT_MS).toBeGreaterThan(GATE_TIMEOUT_MS);
    expect(E2E_GATE_TIMEOUT_MS).toBeGreaterThan(GATE_TIMEOUT_MS);
    expect(INTEGRATION_GATE_TIMEOUT_MS).toBeGreaterThan(GATE_TIMEOUT_MS);
  });

  it('every gate is an npm script, so a person runs exactly what CI runs', () => {
    for (const gate of repositoryGates(true)) {
      expect(gate.command).toBe('pnpm');
      expect(gate.args[0]).toBe('run');
    }
  });
});

describe('gatesFor', () => {
  it('gives a workspace the same seven ideas, scoped to it', () => {
    const gates = gatesFor('web');

    expect(gates.map((gate) => gate.number)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(gates[0]?.args).toContain('web');
  });

  it('runs a workspace’s own scripts inside it, and the shared tools at the root', () => {
    const gates = gatesFor('backend');
    const formatting = gates.find((gate) => gate.name === 'formatting');
    const types = gates.find((gate) => gate.name === 'types');

    expect(formatting?.dir).toBeUndefined();
    expect(types?.dir).toBe('backend');
  });
});
