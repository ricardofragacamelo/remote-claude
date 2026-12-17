import { useState } from 'react';

import { followStep } from '../lib/followed-step';
import type { StepFocus } from '../components/BuilderComposer';

/**
 * The step the next request to the assistant is about (plan 41, B-10): chosen on the canvas or in the
 * inspector, it goes on being that step when it is renamed (S-59), and is let go — and said — when it
 * is deleted (S-60).
 *
 * @param names the steps of the drawing, in its order
 */
export function useStepFocus(names: readonly string[]): StepFocus {
  const [pointed, setPointed] = useState<{
    readonly step: string | null;
    readonly names: readonly string[];
    readonly gone: string | null;
  }>({ step: null, names, gone: null });

  if (pointed.step !== null && pointed.names !== names) {
    const followed = followStep(pointed.step, pointed.names, names);
    setPointed(
      followed.kind === 'gone'
        ? { step: null, names, gone: pointed.step }
        : { ...pointed, names, step: followed.kind === 'renamed' ? followed.name : pointed.step },
    );
  }

  return {
    step: pointed.step,
    goneStep: pointed.gone,
    set: (step) => {
      setPointed({ step, names, gone: null });
    },
  };
}
