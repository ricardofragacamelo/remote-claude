import { useTranslation } from 'react-i18next';

import { PressedChoice } from '@/shared/components/PressedChoice';

/** What the panel under the text shows. */
export type EditorTab = 'step' | 'test' | 'history' | 'permissions';

const TABS: readonly EditorTab[] = ['step', 'test', 'history', 'permissions'];

/** The words of each tab — named in full for the check of the catalogues. */
const TAB_KEYS: Readonly<Record<EditorTab, string>> = {
  step: 'workflowEditor.tab.step',
  test: 'workflowEditor.tab.test',
  history: 'workflowEditor.tab.history',
  // Plan 42, B-18: what the workflow will be able to do, always at hand.
  permissions: 'workflowEditor.tab.permissions',
};

/**
 * What the inspector shows: the step, the test, the versions, the permissions (plan 39, D-14; plan
 * 42) — each tab whole, the row wrapping when the inspector is narrow.
 */
export function EditorTabs({
  tab,
  onTab,
}: {
  readonly tab: EditorTab;
  onTab(tab: EditorTab): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <PressedChoice
      label={t('workflowEditor.tab.label')}
      value={tab}
      options={TABS.map((each) => [each, t(TAB_KEYS[each])] as const)}
      onChange={onTab}
      size="sm"
      className="border-b bg-sidebar p-1 [&>button]:whitespace-nowrap"
    />
  );
}
