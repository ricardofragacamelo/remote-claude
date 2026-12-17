import { useTranslation } from 'react-i18next';

import { DialogFrame } from '@/shared/components/DialogFrame';
import { Button } from '@/shared/components/ui/button';

export interface EndConversationProps {
  onKeep(): void;
  onEnd(): void;
  /** What ending loses — translated. */
  readonly description: string;
}

/**
 * Asked before a conversation with the assistant ends (plan 39, D-13; plan 41, S-69): what is lost with
 * it, and the way back to it.
 */
export function EndConversation(props: EndConversationProps): React.JSX.Element {
  const { description, onKeep, onEnd } = props;
  const { t } = useTranslation();
  const answers = (
    <>
      <Button variant="outline" onClick={onKeep}>
        {t('workflowEditor.builder.keep')}
      </Button>
      <Button variant="destructive" onClick={onEnd}>
        {t('workflowEditor.builder.end')}
      </Button>
    </>
  );
  return (
    <DialogFrame
      open
      onClose={onKeep}
      title={t('workflowEditor.builder.endTitle')}
      description={description}
      footer={answers}
    />
  );
}
