import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ErrorState } from '@/shared/components/ErrorState';
import { Button } from '@/shared/components/ui/button';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { useTerminalProfiles } from '../hooks/useTerminalProfiles';
import type { TerminalProfilesControl } from '../hooks/useTerminalProfiles';
import { inputOf, localErrors, rowsOf, serverErrors } from '../lib/profile-form';
import type { FieldErrors, ProfileRow } from '../lib/profile-form';
import type { TerminalProfiles } from '../types/terminal';
import { FieldError, PROFILE_FIELD, ProfileRowFields } from './ProfileRowFields';

/**
 * The shell profiles (plan 12, B-21, D-13): the account's shell and the detected ones, read only; the
 * person's own — name, absolute path, arguments —, created, edited and removed with the errors said
 * beside each field, the browser's first and then the server's; and the default a new terminal uses.
 */
export function ProfilesEditor(): React.JSX.Element {
  const { t } = useTranslation();
  const control = useTerminalProfiles();

  return (
    <section
      id="setting-terminalProfiles"
      tabIndex={-1}
      aria-labelledby="terminal-profiles-title"
      className="flex flex-col gap-3 rounded-lg border border-border p-4"
    >
      <h3 id="terminal-profiles-title" className="text-ui font-ui-strong">
        {t('terminal.settingsProfiles.title')}
      </h3>
      <p className="text-ui text-muted-foreground">{t('terminal.settingsProfiles.description')}</p>

      {control.loading && (
        <div role="status" aria-label={t('terminal.state.loading')} className="flex flex-col gap-1">
          <Skeleton className="h-row w-2/3" />
          <Skeleton className="h-row w-1/2" />
        </div>
      )}
      {control.error !== null && <ErrorState error={control.error} onRetry={control.reload} />}
      {control.profiles !== undefined && (
        // Made once, from what the server keeps: a save does not take back what is being typed.
        <ProfilesForm key="loaded" profiles={control.profiles} control={control} />
      )}
    </section>
  );
}

interface ProfilesFormProps {
  readonly profiles: TerminalProfiles;
  readonly control: TerminalProfilesControl;
}

function ProfilesForm({ profiles, control }: ProfilesFormProps): React.JSX.Element {
  const { t } = useTranslation();
  const [rows, setRows] = useState<ProfileRow[]>(() => rowsOf(profiles.profiles));
  const [defaultProfile, setDefaultProfile] = useState(profiles.defaultProfile);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saved, setSaved] = useState(false);
  const [refused, setRefused] = useState<TerminalProfilesControl['saveError']>(null);
  const fixed = profiles.profiles.filter((profile) => profile.source !== 'custom');
  const names = [...fixed.map((profile) => profile.name), ...rows.map((row) => row.name.trim())];

  const edit = (next: ProfileRow[]): void => {
    setSaved(false);
    setRows(next);
  };

  const submit = async (): Promise<void> => {
    const local = localErrors(
      rows,
      fixed.map((profile) => profile.name),
      defaultProfile,
    );
    setErrors(local);

    if (Object.keys(local).length > 0) return;

    const error = await control.save(inputOf(rows, defaultProfile, profiles.shellIntegration));
    setRefused(error);
    setErrors(error === null ? {} : serverErrors(error.details));
    setSaved(error === null);
  };

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <ul
        aria-label={t('terminal.settingsProfiles.builtIn')}
        className="flex flex-col gap-1 text-ui"
      >
        {fixed.map((profile) => (
          <li key={profile.name} className="flex flex-wrap gap-x-2">
            <span className="font-ui-strong">{profile.name}</span>
            <span className="font-code break-all">{profile.path}</span>
            <span className="text-muted-foreground">
              {t(`terminal.profileSource.${profile.source}`)}
            </span>
          </li>
        ))}
      </ul>

      {rows.length === 0 && (
        <p className="text-ui text-muted-foreground">{t('terminal.settingsProfiles.none')}</p>
      )}
      {rows.map((row, index) => (
        <ProfileRowFields
          key={index}
          index={index}
          row={row}
          errors={errors}
          onChange={(patch) => {
            edit(rows.map((each, at) => (at === index ? { ...each, ...patch } : each)));
          }}
          onRemove={() => {
            edit(rows.filter((_, at) => at !== index));
          }}
        />
      ))}

      <Button
        type="button"
        variant="outline"
        className="self-start"
        onClick={() => {
          edit([...rows, { name: '', path: '', args: '' }]);
        }}
      >
        <Plus className="size-4" aria-hidden />
        {t('terminal.settingsProfiles.add')}
      </Button>

      <div className="flex flex-col gap-0.5 text-ui-sm md:w-64">
        <label htmlFor="terminal-profile-default">{t('terminal.settingsProfiles.default')}</label>
        <select
          id="terminal-profile-default"
          className={PROFILE_FIELD}
          value={defaultProfile ?? ''}
          aria-invalid={errors['defaultProfile'] !== undefined}
          aria-describedby={
            errors['defaultProfile'] === undefined ? undefined : 'terminal-profile-default-error'
          }
          onChange={(event) => {
            setSaved(false);
            setDefaultProfile(event.target.value === '' ? null : event.target.value);
          }}
        >
          <option value="">{t('terminal.settingsProfiles.defaultAccount')}</option>
          {names
            .filter((name) => name !== '')
            .map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
        </select>
        <FieldError id="terminal-profile-default-error" rule={errors['defaultProfile']} />
      </div>

      {refused !== null && refused.details.length === 0 && <ErrorState error={refused} />}

      <div className="flex items-center gap-2">
        <Button type="submit" disabled={control.saving}>
          {control.saving ? t('terminal.settings.saving') : t('terminal.settingsProfiles.save')}
        </Button>
        {saved && (
          <p role="status" className="text-ui-sm text-muted-foreground">
            {t('terminal.settingsProfiles.saved')}
          </p>
        )}
      </div>
    </form>
  );
}
