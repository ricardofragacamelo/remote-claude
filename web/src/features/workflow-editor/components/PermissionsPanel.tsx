import { Bot, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import type { WorkflowSchedule } from '@remote-claude/contracts';

import { ActivationSummary, ScheduleNext } from '@/features/workflow';
import type { SessionAgentLine } from '../lib/session-agents';

export interface PermissionsPanelProps {
  /** The text on the editor — read as it changes (S-108). */
  readonly text: string;
  /** The agent of each session and responder, the defaults resolved for the screen (D-16). */
  readonly agents: readonly SessionAgentLine[];
  /** The line of the text a reviewer goes to (S-109). */
  onGoLine(line: number): void;
  /** When the version on fires next — a workflow on a `schedule` (plan 42, D-17). */
  readonly schedule?: WorkflowSchedule | null;
}

/** One session or responder: who it is, and the agent, the model and the effort it runs with (S-137). */
function AgentRow({
  agent,
  onGoLine,
}: {
  readonly agent: SessionAgentLine;
  onGoLine(line: number): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const said = [agent.engineName, agent.model, agent.effort].filter((part) => part !== null);
  return (
    <li>
      <button
        type="button"
        className="flex w-full flex-col items-start gap-0.5 rounded-md px-2 py-1.5 text-left hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
        disabled={agent.line === null}
        onClick={() => {
          if (agent.line !== null) {
            onGoLine(agent.line);
          }
        }}
      >
        <span className="flex items-center gap-1.5 font-ui-strong">
          <Bot aria-hidden className="size-4 text-muted-foreground" />
          {agent.role === 'session'
            ? t('workflowEditor.permissions.session', { step: agent.name })
            : t('workflowEditor.permissions.responder', { name: agent.name })}
        </span>
        <span className="text-ui-xs text-muted-foreground">{said.join(' · ')}</span>
        {agent.defaulted && (
          <span className="text-ui-xs text-muted-foreground">
            {t('workflowEditor.permissions.defaulted')}
          </span>
        )}
      </button>
    </li>
  );
}

/**
 * "Permissions" (plan 42, B-18, D-12, D-17): what the workflow on the editor will be able to do,
 * always at hand and live — the autonomy, the rules it grants, the sessions and the folders, the
 * email, the webhook and the schedule, the limits it lacks — by the same reading the review of an
 * activation makes, each line a click away from the text; and the agent, the model and the effort of
 * each session and responder, the default said when nothing is chosen (S-137).
 */
export function PermissionsPanel({
  text,
  agents,
  onGoLine,
  schedule = null,
}: PermissionsPanelProps): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <section aria-labelledby="permissions-title" className="flex flex-col gap-3 p-3 text-ui-sm">
      <div className="flex items-center gap-2">
        <ShieldCheck aria-hidden className="size-4 text-muted-foreground" />
        <h2 id="permissions-title" className="font-ui-strong">
          {t('workflowEditor.permissions.title')}
        </h2>
      </div>
      <p className="text-ui-xs text-muted-foreground">{t('workflowEditor.permissions.help')}</p>
      {agents.length > 0 && (
        <section aria-labelledby="permissions-agents" className="flex flex-col gap-1">
          <h3 id="permissions-agents" className="font-ui-strong">
            {t('workflowEditor.permissions.agents')}
          </h3>
          <ul className="flex flex-col">
            {agents.map((agent) => (
              <AgentRow key={`${agent.role}:${agent.name}`} agent={agent} onGoLine={onGoLine} />
            ))}
          </ul>
        </section>
      )}
      {schedule !== null && <ScheduleNext schedule={schedule} />}
      <ActivationSummary text={text} onLine={onGoLine} />
    </section>
  );
}
