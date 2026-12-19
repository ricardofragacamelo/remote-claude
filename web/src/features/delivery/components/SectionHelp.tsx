import { CircleHelp } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { HelpDrawer } from '@/shared/components/HelpDrawer';
import { Button } from '@/shared/components/ui/button';
import { useIsDesktop } from '@/shared/hooks/useMediaQuery';

export interface SectionHelpProps {
  /** Translated — the name and the purpose of the section. */
  readonly title: string;
  readonly purpose: string;
  /** The prefix of the help keys — `<help>.what`, `<help>.states`, `<help>.notRecorded`. */
  readonly help: string;
}

/** The `(?)` of a section and the drawer it opens, as the other sections of Settings have. */
export function SectionHelp({ title, purpose, help }: SectionHelpProps): React.JSX.Element {
  const { t } = useTranslation();
  const desktop = useIsDesktop();
  const headingId = useId();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        onClick={() => {
          setOpen(true);
        }}
      >
        <CircleHelp className="size-4" aria-hidden />
        {t('mail.settings.helpOpen')}
      </Button>
      <HelpDrawer
        open={open}
        onOpenChange={setOpen}
        side={desktop ? 'right' : 'bottom'}
        title={title}
        purpose={purpose}
        help={help}
        shortcuts={[]}
        headingId={headingId}
      />
    </>
  );
}
