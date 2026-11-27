import { createStore } from 'zustand/vanilla';
import type { StoreApi } from 'zustand/vanilla';

import { perFolder } from '@/shared/lib/per-folder';

/** What the Output tab of one folder tab keeps — never another tab's. */
export interface OutputState {
  /** The runs "clear" took off the tab — the sessions keep them. */
  readonly cleared: ReadonlySet<string>;

  /** Whether the tab keeps the newest run in view as runs arrive. */
  readonly follow: boolean;
}

const outputs = perFolder<StoreApi<OutputState>>(() =>
  createStore<OutputState>(() => ({ cleared: new Set<string>(), follow: true })),
);

/** The Output tab of a folder tab. */
export function outputStore(folder: string): StoreApi<OutputState> {
  return outputs.of(folder);
}

/** Lets go of a folder's Output tab — or every one's for `null`. */
export function forgetOutput(folder: string | null): void {
  outputs.forget(folder);
}
