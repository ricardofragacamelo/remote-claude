import { useTranslation } from 'react-i18next';

import type { Health } from '../hooks/useHealth';
import type { EngineHealthExtension } from '../lib/engine-health';
import { CATEGORY_KEYS, titleOf } from '../lib/health-items';
import type { HealthGroup } from '../types/health';
import { HealthCheckCard } from './HealthCheckCard';

export interface HealthGroupsProps {
  readonly groups: readonly HealthGroup[];
  readonly health: Health;
  readonly operator: boolean;
  readonly extensions: readonly EngineHealthExtension[];
}

/** What a group is called: its category, translated — or the engine's own name. */
function nameOf(t: (key: string) => string, group: HealthGroup): string {
  return (
    group.engine?.displayName ?? t(CATEGORY_KEYS[group.category as keyof typeof CATEGORY_KEYS])
  );
}

/** One group: its heading, the action its engine's extension brings for an operator, its checks. */
function Group({
  group,
  health,
  operator,
  extensions,
}: Omit<HealthGroupsProps, 'groups'> & { readonly group: HealthGroup }): React.JSX.Element {
  const { t } = useTranslation();
  const name = nameOf(t, group);
  const headingId = `health-group-${group.id.replace(/[^\w-]/g, '-')}`;
  const actions = operator
    ? extensions.filter((extension) => extension.engine === group.engine?.id)
    : [];
  const traceId = operator ? (health.report?.traceId ?? null) : null;

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <h2 id={headingId} className="text-ui font-ui-strong">
        {name}
      </h2>
      {actions.map(({ id, Action }) => (Action === undefined ? null : <Action key={id} />))}
      <ul className="flex flex-col gap-2">
        {group.items.map((item) => (
          <HealthCheckCard
            key={item.id}
            item={item}
            title={titleOf(t, item, extensions)}
            running={health.running === item.id || health.running === 'all'}
            busy={health.running !== null}
            onCheck={health.checkOne}
            traceId={traceId}
          />
        ))}
      </ul>
    </section>
  );
}

/**
 * The checks by group, the groups with a problem first (plan 18, B-29, S-110) — one group per engine,
 * named as `GET /engines` names it.
 */
export function HealthGroups(props: HealthGroupsProps): React.JSX.Element {
  return (
    <div className="flex flex-col gap-4">
      {props.groups.map((group) => (
        <Group key={group.id} group={group} {...props} />
      ))}
    </div>
  );
}
