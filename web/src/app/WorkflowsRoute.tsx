import { Suspense, lazy, useCallback } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { saveByLink } from '@/features/explorer';
import { workbenchLocation } from './workbench-location';
import { assistantEntryOf, diagnoseSearchOf, editorSearchOf, resumingOf } from './editor-search';
import type { RunTarget } from './editor-search';
import {
  RunPanel,
  placeOfSearch,
  searchOfPlace,
  RunsScreen,
  TemplatesScreen,
  WorkflowsScreen,
  workflowHelpExtras,
} from '@/features/workflow';
import type { WorkflowAssistant } from '@/features/workflow';
import { ScreenFrame } from '@/shared/components/ScreenFrame';
import { Button } from '@/shared/components/ui/button';

/**
 * The editor of a workflow, a chunk of its own (plan 36, B-04, S-06): the YAML document and the
 * completion of the format it carries never reach the first page.
 */
const WorkflowEditor = lazy(() =>
  import('@/features/workflow-editor').then((module) => ({ default: module.WorkflowEditor })),
);

/** The assistant where there is no editor (plan 41, F3) — in the editor's chunk, asked for when used. */
const DescribeWorkflow = lazy(() =>
  import('@/features/workflow-editor').then((module) => ({ default: module.DescribeWorkflow })),
);
const ListActivationReview = lazy(() =>
  import('@/features/workflow-editor').then((module) => ({
    default: module.ListActivationReview,
  })),
);

/**
 * What the assistant does from the list of workflows (plan 41, B-12, B-13): writing a new workflow,
 * which opens in its editor with the conversation, and reviewing a version before it is turned on,
 * whose findings lead to their step in the editor.
 */
function useListAssistant(): WorkflowAssistant {
  const navigate = useNavigate();
  return {
    describe: ({ onClose }) => (
      <Suspense fallback={null}>
        <DescribeWorkflow
          onClose={onClose}
          onCreated={(workflowId, conversation) => {
            void navigate({
              to: '/workflows/$workflowId/edit',
              params: { workflowId },
              search: conversation === null ? {} : { assistant: conversation },
            });
          }}
        />
      </Suspense>
    ),
    review: (about) => (
      <Suspense fallback={null}>
        <ListActivationReview
          about={about}
          onSee={(step) => {
            void navigate({
              to: '/workflows/$workflowId/edit',
              params: { workflowId: about.workflowId },
              search: { step },
            });
          }}
        />
      </Suspense>
    ),
  };
}

/** A session of a run, opened in the panel of its folder (plan 32, S-205). */
function useSessionWatcher(): (session: { readonly id: string; readonly folder: string }) => void {
  const navigate = useNavigate();
  return useCallback(
    (session) => {
      void navigate({
        to: '/workbench',
        search: { folder: session.folder, session: session.id },
      });
    },
    [navigate],
  );
}

/** Opens one run's panel. */
function useRunOpener(): (runId: string) => void {
  const navigate = useNavigate();
  return useCallback(
    (runId: string) => {
      void navigate({ to: '/workflows/runs/$runId', params: { runId } });
    },
    [navigate],
  );
}

/**
 * `/workflows` — the workflows of the user (plan 32, B-36): a screen of its own, beside the decision
 * box; its help says what each state means, what a review shows and what never leaves the backend.
 */
export function WorkflowsRoute(): React.JSX.Element {
  const { t } = useTranslation();
  const onOpenRun = useRunOpener();
  const { created } = useSearch({ from: '/_frame/workflows' });
  const navigate = useNavigate();
  const assistant = useListAssistant();
  return (
    <ScreenFrame
      title={t('workflow.screen.title')}
      purpose={t('workflow.screen.purpose')}
      help="workflow.help"
      wide
    >
      <WorkflowsScreen
        onSave={saveByLink}
        onOpenRun={onOpenRun}
        assistant={assistant}
        onEdit={(workflowId) => {
          void navigate({ to: '/workflows/$workflowId/edit', params: { workflowId } });
        }}
        onTemplates={() => {
          void navigate({ to: '/workflows/run' });
        }}
        onOpenRuns={() => {
          void navigate({ to: '/workflows/runs' });
        }}
        {...(created === undefined ? {} : { highlight: created })}
      />
    </ScreenFrame>
  );
}

/**
 * `/workflows/run` — "Start from a model" (plan 34, B-30, D-99): the models of the product and the
 * form of each, reached from "New workflow" and with the way back to the list; the run starts and its
 * panel opens, or "Customize" makes it a workflow of the person's.
 */
export function TemplatesRoute(): React.JSX.Element {
  const { t } = useTranslation();
  const onOpenRun = useRunOpener();
  const navigate = useNavigate();
  return (
    <ScreenFrame
      title={t('workflow.templates.title')}
      purpose={t('workflow.templates.purpose')}
      help="workflow.templatesHelp"
      actions={
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            void navigate({ to: '/workflows' });
          }}
        >
          <ArrowLeft className="size-4" aria-hidden />
          {t('workflow.templates.back')}
        </Button>
      }
      extra={workflowHelpExtras(t)}
    >
      <TemplatesScreen
        onStarted={onOpenRun}
        onCustomized={(workflowId) => {
          void navigate({ to: '/workflows', search: { created: workflowId } });
        }}
      />
    </ScreenFrame>
  );
}

/**
 * `/workflows/$workflowId/edit` — the editor of a workflow (plan 36, B-08): its help says what the
 * canvas and the text are, what the states of a drawing mean and that nothing runs while editing.
 */
export function WorkflowEditorRoute(): React.JSX.Element {
  const { t } = useTranslation();
  const { workflowId } = useParams({ from: '/_frame/workflows/$workflowId/edit' });
  const search = useSearch({ from: '/_frame/workflows/$workflowId/edit' });
  const navigate = useNavigate();
  const watchSession = useSessionWatcher();
  const toRun = (target: RunTarget): void => {
    void navigate({
      to: '/workflows/runs/$runId',
      params: { runId: target.runId },
      search: target.search,
    });
  };
  // Editing to resume a run (plan 36, B-25): the run and the way back to it, from the address.
  const way = resumingOf(search);
  const resume =
    way === null
      ? {}
      : {
          resuming: way.resuming,
          onResume: (version: number) => {
            toRun(way.back(version));
          },
          onGiveUp: () => {
            toRun(way.giveUp);
          },
        };
  return (
    <ScreenFrame
      title={t('workflowEditor.screen.title')}
      purpose={t('workflowEditor.screen.purpose')}
      help="workflowEditor.help"
      fill
    >
      <div className="flex min-h-0 flex-1 flex-col">
        <Suspense
          fallback={
            <p role="status" className="p-6 text-muted-foreground">
              {t('workflowEditor.screen.loading')}
            </p>
          }
        >
          <WorkflowEditor
            key={workflowId}
            workflowId={workflowId}
            guard
            onBack={() => {
              void navigate({ to: '/workflows' });
            }}
            onOpenWorkflow={(id) => {
              void navigate({ to: '/workflows/$workflowId/edit', params: { workflowId: id } });
            }}
            assistant={assistantEntryOf(search)}
            step={search.run === undefined ? (search.step ?? null) : null}
            onWatchSession={watchSession}
            {...resume}
          />
        </Suspense>
      </div>
    </ScreenFrame>
  );
}

/** `/workflows/runs` — the runs, live (plan 32, B-37). */
export function RunsRoute(): React.JSX.Element {
  const onOpenRun = useRunOpener();
  const { t } = useTranslation();
  return (
    <ScreenFrame
      title={t('workflow.runsScreen.title')}
      purpose={t('workflow.runsScreen.purpose')}
      help="workflow.runsHelp"
    >
      <RunsScreen onOpenRun={onOpenRun} />
    </ScreenFrame>
  );
}

/** `/workflows/runs/$runId` — one run, its panel (plan 32, B-38); "Watch" opens its session. */
export function RunRoute(): React.JSX.Element {
  const { t } = useTranslation();
  const { runId } = useParams({ from: '/_frame/workflows/runs/$runId' });
  const search = useSearch({ from: '/_frame/workflows/runs/$runId' });
  const navigate = useNavigate();
  const watchSession = useSessionWatcher();
  return (
    <ScreenFrame
      title={t('workflow.panel.title')}
      purpose={t('workflow.panel.purpose')}
      help="workflow.runsHelp"
      extra={workflowHelpExtras(t)}
    >
      <RunPanel
        key={runId}
        runId={runId}
        place={placeOfSearch(search)}
        onPlace={(place) => {
          // The tab, the node and the batch live in the address — a link opens them (S-126).
          void navigate({
            to: '/workflows/runs/$runId',
            params: { runId },
            search: searchOfPlace(place),
            replace: true,
          });
        }}
        onEditAndResume={(request) => {
          void navigate({
            to: '/workflows/$workflowId/edit',
            params: { workflowId: request.workflowId },
            search: editorSearchOf(request),
          });
        }}
        onAskAssistant={(request) => {
          void navigate({
            to: '/workflows/$workflowId/edit',
            params: { workflowId: request.workflowId },
            search: diagnoseSearchOf(request),
          });
        }}
        onWatchSession={watchSession}
        onOpenConversation={(conversation) => {
          // Read-only, in the history of its folder (plan 33, B-17).
          void navigate({
            href: workbenchLocation({ folder: conversation.folder, conversation: conversation.id }),
          });
        }}
      />
    </ScreenFrame>
  );
}
