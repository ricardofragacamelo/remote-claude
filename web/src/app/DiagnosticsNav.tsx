import { Link } from '@tanstack/react-router';
import { HeartPulse, ScrollText } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/**
 * The two screens of "Logs and diagnostics" (plan 18, D-08): one entry of the navigation, two
 * subjects with a route, a frame and a help of their own. A link each, so the address says which one
 * is on screen and the back button walks between them.
 */
export function DiagnosticsNav(): React.JSX.Element {
  const { t } = useTranslation();
  const linkClass =
    'flex min-h-touch items-center gap-2 rounded-md px-3 text-ui hover:bg-accent md:min-h-8';
  const activeProps = { className: 'bg-accent text-accent-foreground' };

  return (
    <nav aria-label={t('diagnostics.nav.label')}>
      <ul className="flex flex-row flex-wrap gap-1">
        <li>
          <Link to="/diagnostics/health" className={linkClass} activeProps={activeProps}>
            <HeartPulse className="size-4" aria-hidden />
            {t('diagnostics.nav.health')}
          </Link>
        </li>
        <li>
          <Link to="/diagnostics/logs" className={linkClass} activeProps={activeProps}>
            <ScrollText className="size-4" aria-hidden />
            {t('diagnostics.nav.logs')}
          </Link>
        </li>
      </ul>
    </nav>
  );
}
