import { PanelBottom } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/components/ui/tabs';
import { useRegistry } from '@/shared/hooks/useRegistry';
import { useFolderTab } from '../hooks/useFolderTab';
import { panelTabs } from '../store/registries';
import { ViewPlaceholder } from './ViewPlaceholder';

export interface BottomPanelProps {
  readonly folder: string;
}

/**
 * The bottom panel: the tabs plans 08 and 12 register — the terminal, the output of a session. With
 * none registered it says what will live here, rather than showing an empty strip.
 */
export function BottomPanel({ folder }: BottomPanelProps): React.JSX.Element {
  const { t } = useTranslation();
  const tabs = useRegistry(panelTabs);
  const { panelTab, pickPanelTab } = useFolderTab(folder);
  const [first] = tabs;
  // The tab picked, while it is still registered — the first one otherwise.
  const shown = tabs.find((tab) => tab.id === panelTab) ?? first;

  return (
    <section
      aria-label={t('workbench.panel.label')}
      className="flex h-full min-h-0 flex-col bg-background"
    >
      {shown === undefined ? (
        <ViewPlaceholder
          icon={PanelBottom}
          title={t('workbench.panel.placeholderTitle')}
          description={t('workbench.panel.placeholderDescription')}
        />
      ) : (
        <Tabs
          value={shown.id}
          onValueChange={pickPanelTab}
          className="flex min-h-0 flex-1 flex-col"
        >
          <TabsList className="px-2">
            {tabs.map((tab) => (
              <TabsTrigger key={tab.id} value={tab.id}>
                {t(tab.labelKey)}
              </TabsTrigger>
            ))}
          </TabsList>
          {tabs.map((tab) => (
            // Each tab owns its scrolling: a terminal sizes itself to the space it is given.
            <TabsContent key={tab.id} value={tab.id} className="flex flex-col overflow-hidden">
              <tab.component folder={folder} />
            </TabsContent>
          ))}
        </Tabs>
      )}
    </section>
  );
}
