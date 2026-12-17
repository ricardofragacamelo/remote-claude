import { Check, Copy, Download, KeyRound } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Callout } from '@/shared/components/Callout';
import { DialogFrame } from '@/shared/components/DialogFrame';
import { Button } from '@/shared/components/ui/button';
import { ENV_FILE_NAME } from '../hooks/useEnvFile';
import type { EnvFile } from '../hooks/useEnvFile';

/**
 * The `.env` the configuration on screen makes, to read before taking it: the file as it will be
 * saved, how long it is, that its secrets are empty — and "Copy" and "Save to file" (S-111, S-118,
 * S-119).
 */
export function EnvFileDialog({ file }: { readonly file: EnvFile }): React.JSX.Element {
  const { t } = useTranslation();
  const CopyIcon = file.copy.state === 'copied' ? Check : Copy;
  const copyLabel =
    file.copy.state === 'copied'
      ? t('installationSettings.envFile.copied')
      : t('installationSettings.envFile.copy');

  return (
    <DialogFrame
      open={file.open}
      wide
      onClose={() => {
        file.setOpen(false);
      }}
      title={t('installationSettings.envFile.title')}
      description={t('installationSettings.envFile.description')}
      footer={
        <>
          <Button
            variant="outline"
            onClick={() => {
              file.setOpen(false);
            }}
          >
            {t('installationSettings.envFile.close')}
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              file.copy.copy();
            }}
          >
            <CopyIcon className="size-4" aria-hidden />
            {copyLabel}
          </Button>
          <Button onClick={file.save}>
            <Download className="size-4" aria-hidden />
            {t('installationSettings.envFile.save')}
          </Button>
        </>
      }
    >
      <Callout icon={KeyRound} title={t('installationSettings.envFile.secretsTitle')}>
        {t('installationSettings.envFile.secrets')}
      </Callout>
      <div className="flex items-center justify-between text-ui-xs text-muted-foreground">
        <span className="flex flex-wrap gap-x-3">
          <span>{t('installationSettings.envFile.lines', { count: file.lines })}</span>
          <span>{t('installationSettings.envFile.fileName', { name: ENV_FILE_NAME })}</span>
        </span>
        {file.copy.state === 'failed' && (
          <span role="alert" className="text-destructive">
            {t('installationSettings.envFile.copyFailed')}
          </span>
        )}
      </div>
      <textarea
        readOnly
        wrap="off"
        spellCheck={false}
        aria-label={t('installationSettings.envFile.previewLabel')}
        value={file.content}
        className="h-[55vh] w-full resize-none rounded-lg border border-border bg-muted/40 p-3 font-mono text-ui-xs leading-relaxed focus-visible:outline-2 focus-visible:outline-ring"
      />
    </DialogFrame>
  );
}
