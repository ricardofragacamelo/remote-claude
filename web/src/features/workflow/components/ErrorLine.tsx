import { useTranslation } from 'react-i18next';

/** What a refusal says, as the hooks hand it over. */
export interface Refusal {
  readonly messageKey: string;
  readonly params: Readonly<Record<string, unknown>>;
}

/** The refusal of the last call, in words of the catalogue — nothing while there is none. */
export function ErrorLine({ error }: { readonly error: Refusal | null }): React.JSX.Element | null {
  const { t } = useTranslation();
  if (error === null) {
    return null;
  }
  return (
    <p role="alert" className="text-ui-sm text-destructive">
      {t(error.messageKey, error.params)}
    </p>
  );
}
