import { useTranslation } from 'react-i18next';

import { useEngines } from '@/features/session';
import { WorkflowFolder } from '@/features/workflow';
import { Button } from '@/shared/components/ui/button';
import type { BuilderControl } from '../hooks/useBuilderConversation';
import type { BuilderSetup as Setup } from '../hooks/useBuilderSetup';

/**
 * Before a conversation (plan 38, B-13; D-13, S-65, S-66, S-70): what the assistant is, the folder it
 * reads — required, remembered per workflow —, the model — optional — and "Começar", off with the
 * reason until a folder is chosen; a refusal, in words, keeping what was chosen.
 */
export function BuilderSetup({
  setup,
  opening,
  error,
  onStart,
}: {
  readonly setup: Setup;
  readonly opening: boolean;
  readonly error: BuilderControl['error'];
  /** Called only with a folder chosen — the button is off without one. */
  onStart(folder: string): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const agent = useEngines().nameOf(null);
  const ready = setup.folder !== undefined;
  return (
    <section aria-label={t('workflowEditor.builder.title')} className="flex flex-col gap-3 p-3">
      <p className="text-ui-sm text-muted-foreground">
        {t('workflowEditor.builder.intro', { agent })}
      </p>
      <WorkflowFolder
        label={t('workflowEditor.builder.folder')}
        noneLabel={t('workflowEditor.builder.noFolder')}
        value={setup.folder}
        onChange={setup.setFolder}
      />
      <label className="flex flex-col gap-1 text-ui-sm md:max-w-md">
        {t('workflowEditor.builder.model')}
        <select
          className="h-10 rounded-lg border border-border bg-transparent px-3 text-ui md:h-8"
          value={setup.model ?? ''}
          disabled={!ready}
          onChange={(event) => {
            setup.setModel(event.target.value === '' ? null : event.target.value);
          }}
        >
          <option value="">{t('workflowEditor.builder.defaultModel')}</option>
          {setup.models.map((model) => (
            <option key={model.value} value={model.value}>
              {model.displayName}
            </option>
          ))}
        </select>
      </label>
      {!ready && (
        <p id="builder-needs-folder" className="text-ui-sm text-muted-foreground">
          {t('workflowEditor.builder.needsFolder')}
        </p>
      )}
      {error !== null && (
        <p role="alert" className="text-ui-sm text-destructive">
          {t(error.messageKey, { ...error.params, agent })}
        </p>
      )}
      <div>
        <Button
          onClick={() => {
            onStart(String(setup.folder));
          }}
          disabled={!ready || opening}
          aria-describedby={ready ? undefined : 'builder-needs-folder'}
        >
          {t('workflowEditor.builder.start')}
        </Button>
      </div>
    </section>
  );
}
