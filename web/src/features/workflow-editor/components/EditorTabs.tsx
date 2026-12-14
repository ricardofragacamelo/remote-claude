import { useTranslation } from 'react-i18next';

import { PressedChoice } from '@/shared/components/PressedChoice';

/** What the panel under the text shows. */
export type EditorTab = 'step' | 'palette' | 'test' | 'history' | 'builder';

const TABS: readonly EditorTab[] = ['step', 'palette', 'test', 'history', 'builder'];

/** The words of each tab — named in full for the check of the catalogues. */
const TAB_KEYS: Readonly<Record<EditorTab, string>> = {
  step: 'workflowEditor.tab.step',
  palette: 'workflowEditor.tab.palette',
  test: 'workflowEditor.tab.test',
  history: 'workflowEditor.tab.history',
  builder: 'workflowEditor.tab.builder',
};

/** What the panel under the text shows: the step, the palette, the test, the history, the assistant. */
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
      className="border-b p-1"
    />
  );
}
