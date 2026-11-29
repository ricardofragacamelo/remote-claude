import { useTranslation } from 'react-i18next';

import { RowMenu } from '@/shared/components/RowMenu';
import type { SelectionBarAction } from '@/shared/components/SelectionActionBar';

export interface DeviceRowMenuProps {
  /** The device's name — in the menu's accessible name, so each row's is its own. */
  readonly name: string;
  readonly actions: readonly SelectionBarAction[];
}

/**
 * The `⋯` of a row (plan 17, B-23): the same actions as its context menu, reachable by keyboard and
 * by touch, where a right click is not.
 */
export function DeviceRowMenu({ name, actions }: DeviceRowMenuProps): React.JSX.Element {
  const { t } = useTranslation();

  return <RowMenu label={t('devices.row.menu', { name })} actions={actions} />;
}
