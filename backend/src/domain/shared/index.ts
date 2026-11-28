/** Public surface of the concepts no single domain owns. */
export type { Clock } from './clock';
export type { IdGenerator } from './id-generator';
export { DomainError } from './errors/domain.error';
export { base64Size } from './base64-size';
export { isRecord } from './record';
export { isSensitiveName, REDACTED } from './sensitive-name';
