import { useCallback, useEffect } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';

import { EditorLocation } from '@/features/editor';
import { QuickOpenFolder, SearchLocation } from '@/features/search';
import type { SearchLocationValue } from '@/features/search';
import { PanelCommands, requestToolReveal, useActiveAgentName } from '@/features/session';
import { parseConversationKey } from '@/shared/lib/conversation';
import { TerminalCommands } from '@/features/terminal';
import { FolderShell, Workbench } from '@/features/workbench';
import { FolderGate } from '@/features/workspace';
import { AgentSideBar } from './AgentSideBar';
import { PanelLocation } from './PanelLocation';
import { useOpenFolder } from './navigation';

/** The tool call the address asks to show in its conversation, handed to the panel (plan 14, B-27). */
function ToolRevealLocation({
  conversation,
  around,
}: {
  readonly conversation: string | undefined;
  readonly around: string | undefined;
}): null {
  useEffect(() => {
    const named = conversation === undefined ? null : parseConversationKey(conversation);
    if (named !== null && around !== undefined) {
      requestToolReveal(named, around);
    }
  }, [conversation, around]);
  return null;
}

/**
 * `/workbench?folder=&file=&session=|conversation=` — the folder tabs, with the active one's folder in
 * the URL, the file its editor has active (plan 07, B-40), and what its panel of the agent shows
 * (plan 08, B-12).
 *
 * The folder of the tab on screen is resolved before anything of it shows, the address is replaced
 * by the real path when a link named a symlink, and a session starts on that real path — never on
 * the first root by default, which is the case that started plan 06 (B-16). A `/workbench` naming no
 * folder never gets here: the route sends it to the welcome screen.
 *
 * Every open tab keeps its session attached, the ones not on screen included — the frame holds
 * them (S-181).
 */
export function WorkbenchRoute(): React.JSX.Element {
  const search = useSearch({ from: '/_frame/workbench' });
  const navigate = useNavigate();
  const openFolder = useOpenFolder();

  // Replaced, not pushed: the link that named a symlink is not a place anybody should come back to.
  const moved = useCallback(
    (real: string) => {
      void navigate({ to: '/workbench', search: { folder: real }, replace: true });
    },
    [navigate],
  );

  const home = useCallback(() => {
    void navigate({ to: '/' });
  }, [navigate]);

  // Replaced, not pushed: putting a file on screen is not a step anybody goes back through. What the
  // panel shows stays in the address beside it.
  const fileShown = useCallback(
    (folder: string, file: string | null) => {
      void navigate({
        to: '/workbench',
        search: (previous) => ({ ...previous, folder, file: file ?? undefined }),
        replace: true,
      });
    },
    [navigate],
  );

  // The same for the Search view: its query and toggles, never trimmed of what differs from
  // default — a field at its own default stays out of the address (plan 11, B-15, S-120).
  const searchShown = useCallback(
    (folder: string, next: SearchLocationValue) => {
      void navigate({
        to: '/workbench',
        search: (previous) => ({ ...previous, folder, ...next }),
        replace: true,
      });
    },
    [navigate],
  );

  // The same for the panel of the agent: a session or a conversation, never both (plan 08, D-24).
  const panelShown = useCallback(
    (
      folder: string,
      panel: { readonly session: string | null; readonly conversation: string | null },
    ) => {
      void navigate({
        to: '/workbench',
        search: (previous) => ({
          ...previous,
          folder,
          session: panel.session ?? undefined,
          conversation: panel.conversation ?? undefined,
          // A call asked for is handed to the panel as the address is read; what the panel says
          // after that is its own state, and the call goes from the address.
          around: undefined,
        }),
        replace: true,
      });
    },
    [navigate],
  );

  const renderFolder = useCallback(
    (path: string) => (
      <FolderGate folder={path} onOpen={openFolder} onMoved={moved} onHome={home}>
        {(folder) => (
          <>
            <EditorLocation
              folder={folder.path}
              file={search.file}
              onFile={(file) => {
                fileShown(folder.path, file);
              }}
            />
            <ToolRevealLocation conversation={search.conversation} around={search.around} />
            <PanelLocation
              folder={folder.path}
              session={search.session}
              conversation={search.conversation}
              onPanel={(panel) => {
                panelShown(folder.path, panel);
              }}
            />
            <SearchLocation
              folder={folder.path}
              search={{
                q: search.q,
                isRegex: search.isRegex,
                caseSensitive: search.caseSensitive,
                wholeWord: search.wholeWord,
                include: search.include,
                exclude: search.exclude,
                useIgnoreFiles: search.useIgnoreFiles,
                onlyOpenEditors: search.onlyOpenEditors,
              }}
              onSearch={(next) => {
                searchShown(folder.path, next);
              }}
            />
            <PanelCommands folder={folder.path} />
            <TerminalCommands folder={folder.path} />
            <QuickOpenFolder folder={folder.path} />
            <FolderWorkbenchShell folder={folder.path} />
          </>
        )}
      </FolderGate>
    ),
    [
      fileShown,
      home,
      moved,
      openFolder,
      panelShown,
      searchShown,
      search.conversation,
      search.around,
      search.file,
      search.session,
      search.q,
      search.isRegex,
      search.caseSensitive,
      search.wholeWord,
      search.include,
      search.exclude,
      search.useIgnoreFiles,
      search.onlyOpenEditors,
    ],
  );

  return (
    <Workbench
      active={search.folder}
      onActivate={openFolder}
      onWelcome={home}
      renderFolder={renderFolder}
    />
  );
}

/**
 * The workbench of one folder — a real component, not a render prop, because what names the side
 * bar (plan 28, B-44) has to come from a hook, and a hook needs a component of its own to belong to.
 */
function FolderWorkbenchShell({ folder }: { readonly folder: string }): React.JSX.Element {
  const agentName = useActiveAgentName(folder);

  return (
    <FolderShell folder={folder} agent={<AgentSideBar folder={folder} />} agentName={agentName} />
  );
}
