import { Ellipsis } from 'lucide-react';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';

import { MenuTrigger } from '@/shared/components/MenuTrigger';
import type { SelectionBarAction } from '@/shared/components/SelectionActionBar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/shared/components/ui/dropdown-menu';

/** The look of the icon control that opens the menu — the same as an `IconButton`'s. */
const MENU_BUTTON =
  'inline-flex size-touch shrink-0 items-center justify-center rounded-md transition-colors md:size-7 ' +
  'hover:bg-accent hover:text-accent-foreground';

export interface DeviceRowMenuProps {
  /** The device's name — in the menu's accessible name, so each row's is its own. */
  readonly name: string;
  readonly actions: readonly SelectionBarAction[];
}

/**
 * The `⋯` of a row (plan 17, B-23): the same actions as its context menu, reachable by keyboard and
 * by touch, where a right click is not. An icon, so its name is a tooltip too.
 */
export function DeviceRowMenu({ name, actions }: DeviceRowMenuProps): React.JSX.Element {
  const { t } = useTranslation();
  const label = t('devices.row.menu', { name });

  return (
    <DropdownMenu>
      <MenuTrigger label={label}>
        <MenuButton label={label} />
      </MenuTrigger>
      <DropdownMenuContent
        align="end"
        // An action that moved the focus — the rename field, a dialog — keeps it: the menu gives it
        // back to its trigger only when nothing else took it.
        onCloseAutoFocus={(event) => {
          if (document.activeElement !== null && document.activeElement !== document.body) {
            event.preventDefault();
          }
        }}
      >
        {actions.map((action) => (
          <DropdownMenuItem
            key={action.id}
            disabled={!action.available()}
            onSelect={() => {
              action.run();
            }}
          >
            <action.icon className="size-4" aria-hidden />
            <span>{t(action.labelKey)}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The `⋯` itself: the menu's trigger gives it its ref and its handlers, and it gives them to the button. */
function MenuButton({
  label,
  ...props
}: ComponentProps<'button'> & { readonly label: string }): React.JSX.Element {
  return (
    <button type="button" aria-label={label} className={MENU_BUTTON} {...props}>
      <Ellipsis className="size-4" aria-hidden />
    </button>
  );
}
