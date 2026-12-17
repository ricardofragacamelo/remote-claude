import { api } from '@/shared/api/api';
import type { Setting, SettingsView } from '../types/installation-settings';

/**
 * The "Environment variables" section, as the backend has it (ADR-033): the whole list, a value
 * stored, the environment's restored. Every change names the revision it read (`If-Match`), and the
 * I/O itself is logged by `api.ts`, at both edges — never with a value, which only travels in the
 * body.
 */
const BASE = '/installation-settings';

const revisionHeader = (revision: string): Record<string, string> => ({
  'If-Match': `"${revision}"`,
});

export function fetchInstallationSettings(): Promise<SettingsView> {
  return api.request<SettingsView>(BASE);
}

export function changeInstallationSetting(
  key: string,
  value: string,
  revision: string,
): Promise<Setting> {
  return api.request<Setting>(`${BASE}/${encodeURIComponent(key)}`, {
    method: 'PUT',
    body: { value },
    headers: revisionHeader(revision),
  });
}

export function resetInstallationSetting(key: string, revision: string): Promise<Setting> {
  return api.request<Setting>(`${BASE}/${encodeURIComponent(key)}`, {
    method: 'DELETE',
    headers: revisionHeader(revision),
  });
}
