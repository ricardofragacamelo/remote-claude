import { CircleCheck, CircleSlash, Clock, Moon } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { cn } from '@/shared/lib/utils';
import { agoOf, untilOf } from '../lib/device-time';
import { isLastDay } from '../lib/device-view';
import type { Device } from '../types/device';

/** The words, the icon and the tone of one state — never colour alone. */
interface ChipLook {
  readonly text: string;
  readonly icon: LucideIcon;
  readonly tone: string;
}

/** What the chip of `device` says, at `now`. */
function lookOf(
  device: Device,
  now: number,
  t: ReturnType<typeof useTranslation>['t'],
  locale: string,
): ChipLook {
  if (device.status === 'pending') {
    if (device.pendingExpiresAt === null) {
      return { text: t('devices.status.pending'), icon: Clock, tone: 'bg-warning/15' };
    }

    const left = untilOf(device.pendingExpiresAt, now, locale);

    return isLastDay(device, now)
      ? {
          text: t('devices.status.pendingLastDay', { in: left }),
          icon: Clock,
          tone: 'bg-destructive/15 text-destructive font-ui-strong',
        }
      : {
          text: t('devices.status.pendingExpires', { in: left }),
          icon: Clock,
          tone: 'bg-warning/15',
        };
  }

  if (device.status === 'revoked') {
    return { text: t('devices.status.revoked'), icon: CircleSlash, tone: 'bg-muted' };
  }

  return device.inactive
    ? {
        text: t('devices.status.inactive', { ago: agoOf(device.lastSeenAt, now, locale) }),
        icon: Moon,
        tone: 'bg-muted',
      }
    : { text: t('devices.status.approved'), icon: CircleCheck, tone: 'bg-success/15 text-success' };
}

export interface DeviceStatusChipProps {
  readonly device: Device;
  readonly now: number;
}

/**
 * Where a device is, as a chip (plan 17, B-17): waiting with the countdown — urgent on its last day
 * (S-84) —, approved, inactive for how long, or revoked.
 */
export function DeviceStatusChip({ device, now }: DeviceStatusChipProps): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const look = lookOf(device, now, t, i18n.language);
  const Icon = look.icon;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-ui-xs',
        look.tone,
      )}
    >
      <Icon className="size-3 shrink-0" aria-hidden />
      {look.text}
    </span>
  );
}
