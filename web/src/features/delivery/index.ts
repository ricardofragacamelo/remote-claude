/** Public surface of the `delivery` feature — what leaves the installation: mail and webhooks (plan 37). */
export { MailSection } from './components/MailSection';
export { WebhooksSection } from './components/WebhooksSection';
export { useMailStatus } from './hooks/useMailStatus';
export { useWebhookAllowlist } from './hooks/useWebhookAllowlist';
export type { MailStatus, WebhookEntry } from './types/delivery';
