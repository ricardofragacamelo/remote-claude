import { useTranslation } from 'react-i18next';

import type { ComponentProps } from 'react';
import { LoadStatus } from '@/shared/components/LoadStatus';
import { SectionHelp } from './SectionHelp';

export interface SectionFrameProps {
  /** The keys of the section's name, purpose and loading line, and the prefix of its help. */
  readonly keys: {
    readonly title: string;
    readonly purpose: string;
    readonly loading: string;
    readonly help: string;
  };
  /** What the section reads — its query: loading, refused, read again on "try again". */
  readonly query: {
    readonly isLoading: boolean;
    readonly error: ComponentProps<typeof LoadStatus>['error'];
    refetch(): Promise<unknown>;
  };
  /** Said above the content, whatever the state — where the list comes from. */
  readonly notice?: React.ReactNode;
  readonly children: React.ReactNode;
}

/**
 * What a section of Email and Webhooks has around its content: what it is for, its help, and the
 * loading and error states of what it reads (web/03 · os quatro estados).
 */
export function SectionFrame({
  keys,
  query,
  notice,
  children,
}: SectionFrameProps): React.JSX.Element {
  const { t } = useTranslation();
  const purpose = t(keys.purpose);
  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <p className="max-w-prose text-ui-sm text-muted-foreground">{purpose}</p>
        <SectionHelp title={t(keys.title)} purpose={purpose} help={keys.help} />
      </header>
      {notice}
      <LoadStatus
        isLoading={query.isLoading}
        loadingLabel={t(keys.loading)}
        error={query.error}
        onRetry={() => {
          void query.refetch();
        }}
        rows={3}
      />
      {children}
    </div>
  );
}
