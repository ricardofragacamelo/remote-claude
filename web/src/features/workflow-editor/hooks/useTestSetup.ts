import { useState } from 'react';

/** Where the test begins and which steps fail in it — chosen in the panel and in a node's menu. */
export interface TestSetup {
  /** The step the test begins at — `null`, the first. */
  readonly from: string | null;
  /** The steps that fail in the simulation, the ones the text still has (S-74). */
  readonly failures: readonly string[];
  begin(step: string | null): void;
  /** Puts [step] among the failures, or takes it out. */
  toggle(step: string): void;
  /** Both at once — a test case opened. */
  load(from: string | null, failures: readonly string[]): void;
}

/** The most steps a test fails at once (D-01). */
export const MOST_FAILURES = 20;

/**
 * The start and the failures of the test (plan 42, B-11): kept by the editor, so the menu of a node
 * sets them as the panel does; a step the text no longer has leaves both (S-74).
 */
export function useTestSetup(steps: readonly string[]): TestSetup {
  const [from, setFrom] = useState<string | null>(null);
  const [failures, setFailures] = useState<readonly string[]>([]);
  const known = new Set(steps);
  return {
    from: from !== null && known.has(from) ? from : null,
    failures: failures.filter((step) => known.has(step)),
    begin: setFrom,
    toggle: (step) => {
      setFailures((current) =>
        current.includes(step)
          ? current.filter((each) => each !== step)
          : [...current, step].slice(0, MOST_FAILURES),
      );
    },
    load: (start, failing) => {
      setFrom(start);
      setFailures(failing.slice(0, MOST_FAILURES));
    },
  };
}
