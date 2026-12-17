import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

/**
 * The values `.env.example` declares, uncommented — a configuration `loadConfig` accepts as it is,
 * which is what a fresh installation copies to `.env`. A suite about the configuration of the
 * installation (ADR-033) starts from it so the validator it drives is the real one.
 */
export function exampleEnvironment(): Record<string, string> {
  const file = fileURLToPath(new URL('../../../../.env.example', import.meta.url));
  return { ...parseEnv(readFileSync(file, 'utf8')) } as Record<string, string>;
}
