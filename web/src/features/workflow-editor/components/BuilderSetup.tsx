import { MessageSquarePlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { useEngines } from '@/features/session';
import { WorkflowFolder } from '@/features/workflow';
import { Button } from '@/shared/components/ui/button';
import type { BuilderControl } from '../hooks/useBuilderConversation';
import type { BuilderSetup as Setup } from '../hooks/useBuilderSetup';
import type { Ask } from '../lib/quick-asks';
import { AgentPicker } from '@/features/agent-settings';
import { BuilderQuickAsks } from './BuilderQuickAsks';

/**
 * What every conversation is opened on: the folder it reads, and the agent — the engine, its model
 * and its effort, each with the agent's configured default for that folder in view.
 */
export function FolderAndAgent({ setup }: { readonly setup: Setup }): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <WorkflowFolder
        label={t('workflowEditor.builder.folder')}
        noneLabel={t('workflowEditor.builder.noFolder')}
        value={setup.folder}
        onChange={setup.setFolder}
      />
      <AgentPicker
        agent={setup.agent}
        {...(setup.folder === undefined ? {} : { folder: setup.folder })}
        onChange={setup.setAgent}
      />
    </div>
  );
}

/** How the assistant works, in three steps — what a first look at the panel needs to know. */
function HowItWorks(): React.JSX.Element {
  const { t } = useTranslation();
  const steps = [
    t('workflowEditor.builder.how1'),
    t('workflowEditor.builder.how2'),
    t('workflowEditor.builder.how3'),
  ];
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-border bg-muted/30 p-3">
      <h4 className="text-ui-sm font-ui-strong">{t('workflowEditor.builder.howTitle')}</h4>
      <ol className="flex flex-col gap-1.5">
        {steps.map((step, index) => (
          <li key={step} className="flex items-start gap-2 text-ui-sm">
            <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-ui-xs text-primary-foreground">
              {index + 1}
            </span>
            {step}
          </li>
        ))}
      </ol>
    </div>
  );
}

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
  /**
   * Called only with a folder chosen — the buttons are off without one. [first] is the request made
   * ready that was pressed: it goes once the conversation is open (plan 41, S-55).
   */
  onStart(folder: string, first?: Ask): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const agent = useEngines().nameOf(null);
  const ready = setup.folder !== undefined;
  return (
    <section aria-label={t('workflowEditor.builder.title')} className="flex flex-col gap-3 p-3">
      <p className="text-ui-sm text-muted-foreground">
        {t('workflowEditor.builder.intro', { agent })}
      </p>
      <HowItWorks />
      <div className="flex flex-col gap-2 rounded-lg border border-border p-3">
        <h4 className="text-ui-sm font-ui-strong">{t('workflowEditor.builder.whereTitle')}</h4>
        <FolderAndAgent setup={setup} />
      </div>
      {!ready && (
        <p id="builder-needs-folder" className="text-ui-xs text-warning">
          {t('workflowEditor.builder.needsFolder')}
        </p>
      )}
      {error !== null && (
        <p role="alert" className="text-ui-sm text-destructive">
          {t(error.messageKey, { ...error.params, agent })}
        </p>
      )}
      <BuilderQuickAsks
        disabled={!ready || opening}
        onAsk={(ask) => {
          onStart(String(setup.folder), ask);
        }}
      />
      <Button
        className="w-full"
        onClick={() => {
          onStart(String(setup.folder));
        }}
        disabled={!ready || opening}
        aria-describedby={ready ? undefined : 'builder-needs-folder'}
      >
        <MessageSquarePlus className="size-4" aria-hidden />
        {t('workflowEditor.builder.start')}
      </Button>
    </section>
  );
}
