/**
 * Walks what the worker of `monaco-yaml` loads from the dev server of `web/vite.config.ts`, as a
 * browser would, and prints what went wrong on the way as one line of JSON.
 *
 * - `late`: dependencies the server only found now. Each one makes it bundle them all again, under
 *   whatever page is open — which then runs two copies of React.
 * - `commonJs`: files served as they are although the browser cannot run them.
 * - `served`: how many files were walked, so that an empty walk is not mistaken for a clean one.
 *
 * A process of its own for the reason `public-dev-server.mjs` gives. Nothing listens, and the cache
 * is a folder of the caller's: the one of a `pnpm dev` in progress already knows every dependency.
 *
 * Usage: `node yaml-worker-probe.mjs <cache folder>`
 */

import path from 'node:path';
import process from 'node:process';

import { createServer, parseAst } from 'vite';

const cacheDir = process.argv[2];
if (cacheDir === undefined) {
  process.stderr.write('usage: node yaml-worker-probe.mjs <cache folder>\n');
  process.exit(2);
}

/** Whether the file only speaks CommonJS: it assigns `module.exports`, and imports or exports nothing. */
function isCommonJs(code) {
  return (
    /\bmodule\.exports\b/.test(code) &&
    !parseAst(code).body.some((node) => /^(Import|Export)/.test(node.type))
  );
}

const root = path.join(import.meta.dirname, '..', '..');
const server = await createServer({
  root,
  configFile: path.join(root, 'vite.config.ts'),
  cacheDir,
  logLevel: 'silent',
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
});
const client = server.environments.client;
await client.depsOptimizer?.init();
await client.depsOptimizer?.scanProcessing;

/** Every dependency the server knows of, bundled already or waiting for it. */
function known() {
  const { optimized = {}, discovered = {} } = client.depsOptimizer?.metadata ?? {};
  return Object.keys({ ...optimized, ...discovered });
}
const scanned = new Set(known());

const worker = await client.pluginContainer.resolveId(
  'monaco-yaml/yaml.worker?worker',
  path.join(root, 'src/features/editor/lib/monaco-engine.ts'),
);

const queue = [`/@fs${worker?.id.split('?')[0] ?? ''}?worker_file&type=module`];
const served = new Set();
const commonJs = [];
for (let url = queue.pop(); url !== undefined; url = queue.pop()) {
  if (served.has(url)) {
    continue;
  }
  served.add(url);

  const code = (await client.transformRequest(url))?.code ?? '';
  if (isCommonJs(code)) {
    commonJs.push(url.replace(/^.*\/node_modules\//, '').replace(/\?.*$/, ''));
  }
  // The files served one by one. A bundled dependency lives in the cache, and is ready as it is.
  for (const [, imported] of code.matchAll(/from "(\/@fs\/[^"]+)"/g)) {
    if (imported !== undefined && !imported.includes('/deps/')) {
      queue.push(imported);
    }
  }
}

const late = known().filter((name) => !scanned.has(name));
process.stdout.write(`${JSON.stringify({ late, commonJs, served: served.size })}\n`);

// The optimizer may still be at work on what it found, and nobody waits for it.
process.exit(0);
