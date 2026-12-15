import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { IconButton } from '@/shared/components/IconButton';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';

export interface IconMenuProps {
  readonly icon: LucideIcon;
  /** What the menu is — translated: the button's accessible name and tooltip. */
  readonly label: string;
  readonly align?: 'start' | 'center' | 'end';
  readonly className?: string;
  /** The items of the menu. */
  readonly children: ReactNode;
}

/**
 * A menu opened by a button that is only an icon — the history of the edits, the image of a drawing:
 * the button carries the name and the tooltip, the menu its items.
 */
export function IconMenu({
  icon,
  label,
  align = 'end',
  className,
  children,
}: IconMenuProps): React.JSX.Element {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <IconButton icon={icon} label={label} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align} {...(className === undefined ? {} : { className })}>
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
