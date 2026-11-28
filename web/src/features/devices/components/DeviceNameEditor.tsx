import { useEffect, useId, useRef, useState } from 'react';
import { Pencil } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';

import { IconButton } from '@/shared/components/IconButton';
import { Button } from '@/shared/components/ui/button';
import { useRenameDevice } from '../hooks/useRenameDevice';
import { checkLabel, labelMessageOf } from '../lib/device-label';
import type { LabelProblem } from '../lib/device-label';
import type { Device } from '../types/device';

export interface DeviceNameEditorProps {
  readonly device: Device;

  /** Whether the name is being edited — the screen's, so `F2` and the row's menu can start it. */
  readonly editing: boolean;
  onEditing(editing: boolean): void;
}

/**
 * The device's name, and renaming it in place (plan 17, B-21, D-03, S-100, S-101): `Enter` saves,
 * `Esc` cancels, a label the server would refuse is said before anything is sent, and "use the
 * device's name" drops the owner's label. Renaming is reversible, so it does not confirm: a toast
 * offers to undo it instead.
 */
export function DeviceNameEditor({
  device,
  editing,
  onEditing,
}: DeviceNameEditorProps): React.JSX.Element {
  const { t } = useTranslation();
  const { rename, inFlight, error, reset } = useRenameDevice();
  const [draft, setDraft] = useState(device.displayName);
  const [problem, setProblem] = useState<LabelProblem | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const start = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(editing);
  const errorId = useId();

  // The field takes the focus as the edit starts, and gives it back to "rename" as it ends.
  useEffect(() => {
    if (editing) {
      field.current?.focus();
      field.current?.select();
    } else if (wasEditing.current) {
      start.current?.focus();
    }
    wasEditing.current = editing;
  }, [editing]);

  const begin = (): void => {
    setDraft(device.displayName);
    setProblem(null);
    reset();
    onEditing(true);
  };

  const save = async (label: string | null): Promise<void> => {
    const previous = device.label;
    const changed = await rename(device.id, label);

    if (changed === null) {
      return;
    }

    onEditing(false);
    toast(t('devices.rename.saved', { name: changed.displayName }), {
      action: {
        label: t('devices.rename.undo'),
        onClick: () => {
          void rename(device.id, previous);
        },
      },
    });
  };

  const submit = (): void => {
    const checked = checkLabel(draft);

    if (!checked.ok) {
      setProblem(checked.problem);
      return;
    }

    setProblem(null);
    void save(checked.label);
  };

  const said = labelMessageOf(problem, error);
  const message = said === null ? null : t(said.key, said.params ?? {});

  // The heading stays while the name is edited: the panel's outline does not lose its title.
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2">
      <div className="flex min-w-0 items-start gap-1">
        <h2 className="min-w-0 text-base font-ui-strong break-words">{device.displayName}</h2>
        {!editing && (
          <IconButton ref={start} icon={Pencil} label={t('devices.rename.start')} onClick={begin} />
        )}
      </div>
      {editing && (
        <form
          className="flex min-w-0 flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <label className="flex flex-col gap-1 text-ui-sm">
            {t('devices.rename.label')}
            <input
              ref={field}
              className="h-10 rounded-lg border border-border bg-transparent px-3 text-ui md:h-8"
              value={draft}
              aria-invalid={message !== null}
              aria-describedby={message === null ? undefined : errorId}
              onChange={(event) => {
                setDraft(event.target.value);
                setProblem(null);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  event.preventDefault();
                  event.stopPropagation();
                  onEditing(false);
                }
              }}
            />
          </label>
          {message !== null && (
            <p id={errorId} role="alert" className="text-ui-sm text-destructive">
              {message}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={inFlight}>
              {t('devices.rename.save')}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                onEditing(false);
              }}
            >
              {t('devices.rename.cancel')}
            </Button>
            {device.label !== null && (
              <Button
                type="button"
                variant="outline"
                disabled={inFlight}
                onClick={() => {
                  void save(null);
                }}
              >
                {t('devices.rename.useReported', { name: device.reportedName })}
              </Button>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
