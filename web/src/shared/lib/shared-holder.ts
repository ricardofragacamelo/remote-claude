/**
 * One resource for every holder: started by the first, stopped when the last lets go — the one
 * follow of the decision box (plan 31, D-03), the one watch of the workflow runs (plan 32, B-35).
 *
 * @returns what a holder calls to hold it, which answers what lets it go
 */
export function sharedHolder<T>(start: (argument: T) => () => void): (argument: T) => () => void {
  let holders = 0;
  let stop: (() => void) | null = null;

  return (argument) => {
    holders += 1;
    stop ??= start(argument);
    return () => {
      holders -= 1;
      if (holders === 0) {
        stop?.();
        stop = null;
      }
    };
  };
}
