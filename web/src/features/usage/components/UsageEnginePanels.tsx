import { useRegistry } from '@/shared/hooks/useRegistry';
import { usagePanelAnchor, usagePanels } from '../lib/usage-panels';
import type { UsagePanel } from '../lib/usage-panels';

/**
 * What the engines registered at one place of the screen (plan 16, B-15, B-21) — the subscription
 * notice under the cards, the limits of the account on the overview. Nothing registered, nothing
 * drawn: without the extension the screen does not show them (S-70).
 */
export function UsageEnginePanels({
  placement,
  timeZone,
}: {
  readonly placement: UsagePanel['placement'];
  readonly timeZone: string;
}): React.JSX.Element | null {
  const entries = useRegistry(usagePanels).filter((entry) => entry.placement === placement);

  if (entries.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-col gap-4">
      {entries.map((entry) => (
        <div key={entry.id} id={usagePanelAnchor(entry.id)} tabIndex={-1}>
          <entry.Component timeZone={timeZone} />
        </div>
      ))}
    </div>
  );
}
