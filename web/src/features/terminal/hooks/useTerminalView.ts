import { useCallback, useEffect, useRef } from 'react';

import { terminalController } from './terminal-controller';

/**
 * Puts a terminal's view in the element the returned ref is on, keeps it fitted to it — one resize
 * after the panel stops moving (S-132) — and takes it out, keeping everything, when the element goes.
 *
 * @param leave where the focus goes when the person leaves the terminal by its key (S-135)
 */
export function useTerminalView(
  folder: string,
  key: string,
  leave: () => void,
): (element: HTMLDivElement | null) => void {
  const runtime = terminalController(folder).runtime(key);
  const leaveRef = useRef(leave);
  const observed = useRef<ResizeObserver | null>(null);

  useEffect(() => {
    leaveRef.current = leave;
  });

  useEffect(
    () => () => {
      observed.current?.disconnect();
      runtime?.unmount();
    },
    [runtime],
  );

  return useCallback(
    (element: HTMLDivElement | null) => {
      observed.current?.disconnect();
      observed.current = null;

      if (element === null || runtime === undefined) {
        return;
      }

      runtime.mount(element, () => {
        leaveRef.current();
      });
      observed.current = new ResizeObserver(() => {
        runtime.fit();
      });
      observed.current.observe(element);
    },
    [runtime],
  );
}
