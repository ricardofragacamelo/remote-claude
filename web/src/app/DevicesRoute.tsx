import { useCallback, useMemo } from 'react';
import { useNavigate, useRouterState, useSearch } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { DEVICE_SHORTCUT_COMMANDS, DevicesScreen, devicesScreenHelp } from '@/features/devices';
import type { DevicesSearch } from '@/features/devices';
import { ScreenFrame } from '@/shared/components/ScreenFrame';
import { useShellShortcuts } from './screen-shortcuts';

/**
 * `/devices` — the phones that may answer a permission request, and the ones waiting to be allowed
 * to.
 *
 * A screen of its own, and **not** a section of Settings: approving a phone is a security decision,
 * and it lives beside the audit trail and the rules (plan 06, B-29; plan 17, D-01). The filters, the
 * order, the open device and its approval are all in the search (plan 17, B-16): a link reproduces
 * the screen, and a fresh sign-in comes back to it. Its help is written for somebody who never saw
 * the product, and lists the screen's own shortcuts from the registry (B-23).
 */
export function DevicesRoute(): React.JSX.Element {
  const search = useSearch({ from: '/_frame/devices' });
  const navigate = useNavigate();
  const href = useRouterState({ select: (state) => state.location.href });

  const onSearch = useCallback(
    (next: DevicesSearch, options?: { readonly replace?: boolean }) => {
      void navigate({ to: '/devices', search: next, replace: options?.replace === true });
    },
    [navigate],
  );

  const { t } = useTranslation();
  const shortcuts = useShellShortcuts(DEVICE_SHORTCUT_COMMANDS);
  const extra = useMemo(() => devicesScreenHelp(t), [t]);

  return (
    <ScreenFrame
      title={t('devices.screen.title')}
      purpose={t('devices.screen.purpose')}
      help="devices.help"
      shortcuts={shortcuts}
      extra={extra}
      wide
    >
      <DevicesScreen search={search} onSearch={onSearch} returnTo={href} />
    </ScreenFrame>
  );
}
