import { useRef, useState } from 'react';
import { Bookmark } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import type { AuditView } from '@remote-claude/contracts';

import { Button } from '@/shared/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { useAuditViews } from '../hooks/useAuditViews';
import type { AuditSearch } from '../lib/audit-search';
import { readAuditSearch } from '../lib/audit-search';

export interface AuditViewsMenuProps {
  readonly search: AuditSearch;
  onSearch(next: AuditSearch): void;
}

/**
 * The saved views (plan 14, B-23): save the filters, grouping and sort with a name; open one, which
 * puts its id in the address and applies it (S-99); rename and delete from the list, with "undo" in
 * the notice instead of a confirmation (S-105).
 */
export function AuditViewsMenu({ search, onSearch }: AuditViewsMenuProps): React.JSX.Element {
  const { t } = useTranslation();
  const views = useAuditViews();
  const [naming, setNaming] = useState<{
    mode: 'save' | 'rename';
    view: AuditView | null;
    name: string;
  } | null>(null);
  // The field the person asked for by pressing "save" or "rename" takes the focus as the menu closes.
  const nameField = useRef<HTMLInputElement>(null);

  const open = (view: AuditView): void => {
    onSearch({ ...readAuditSearch(view.filters), view: view.id });
  };
  const remove = async (view: AuditView): Promise<void> => {
    await views.remove(view);
    toast(t('audit.views.deleted', { name: view.name }), {
      action: { label: t('audit.views.undo'), onClick: () => void views.restore(view) },
    });
  };
  const submit = async (): Promise<void> => {
    if (naming === null || naming.name.trim() === '') {
      return;
    }
    if (naming.mode === 'save') {
      const saved = await views.save(naming.name.trim(), search);
      if (saved !== null) {
        onSearch({ ...search, view: saved.id });
      }
    } else if (naming.view !== null) {
      await views.rename(naming.view.id, naming.name.trim());
    }
    setNaming(null);
  };

  return (
    <div className="flex items-center gap-1">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" aria-label={t('audit.views.menu')}>
            <Bookmark aria-hidden className="size-3.5" />
            {t('audit.views.title')}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="w-64"
          onCloseAutoFocus={(event) => {
            if (nameField.current !== null) {
              event.preventDefault();
              nameField.current.focus();
            }
          }}
        >
          <DropdownMenuItem onSelect={() => setNaming({ mode: 'save', view: null, name: '' })}>
            {t('audit.views.save')}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel>
            {t('audit.views.saved', { count: views.views.length, limit: views.limit })}
          </DropdownMenuLabel>
          {views.views.length === 0 && (
            <p className="px-2 py-1 text-ui-xs text-muted-foreground">{t('audit.views.none')}</p>
          )}
          {views.views.map((view) => (
            <div key={view.id} className="flex items-center">
              <DropdownMenuItem className="flex-1 truncate" onSelect={() => open(view)}>
                {view.name}
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => setNaming({ mode: 'rename', view, name: view.name })}
              >
                {t('audit.views.rename')}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void remove(view)}>
                {t('audit.views.delete')}
              </DropdownMenuItem>
            </div>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {naming !== null && (
        <form
          className="flex items-center gap-1"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <label className="sr-only" htmlFor="audit-view-name">
            {t('audit.views.name')}
          </label>
          <input
            id="audit-view-name"
            ref={nameField}
            maxLength={80}
            value={naming.name}
            onChange={(event) => setNaming({ ...naming, name: event.target.value })}
            className="h-8 rounded border border-border bg-background px-2 text-ui-sm"
            placeholder={t('audit.views.name')}
          />
          <Button type="submit">
            {t(naming.mode === 'save' ? 'audit.views.confirmSave' : 'audit.views.confirmRename')}
          </Button>
          <Button type="button" variant="outline" onClick={() => setNaming(null)}>
            {t('audit.views.cancel')}
          </Button>
        </form>
      )}
      {views.writeError !== null && (
        <p role="alert" className="text-ui-xs text-destructive">
          {t(views.writeError.messageKey, views.writeError.params)}
        </p>
      )}
    </div>
  );
}
