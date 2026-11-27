import { create } from 'zustand';
import type { StoreApi, UseBoundStore } from 'zustand';

import { readVisitor, withVisitorChange } from './visitor-storage';
import type { StorageSource } from './visitor-storage';

/** A kept value when it is one of the values it may take — the fallback otherwise. */
export function oneOf<T>(values: readonly T[], value: unknown, fallback: T): T {
  return values.includes(value as T) ? (value as T) : fallback;
}

/** A kept flag when it is one — the fallback otherwise. */
export function flag(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

/** A group of preferences of this browser, and the way to change one of them. */
export interface VisitorPreferencesState<T> {
  readonly preferences: T;

  /** Changes one preference — every screen that reads them takes it at once — and keeps it. */
  set<K extends keyof T>(key: K, value: T[K]): void;
}

/** How a group of preferences is read and kept. */
export interface PreferencesSpec<T> {
  /** The key it is kept under, without the visitor prefix. */
  readonly key: string;
  readonly defaults: T;

  /** A kept value as far as it can be trusted — `undefined` for "not one of mine". */
  parse(value: unknown): T | undefined;
}

/** What a visitor kept — the defaults when the browser keeps nothing, or refuses. */
export function readPreferences<T>(spec: PreferencesSpec<T>, storage?: StorageSource): T {
  return readVisitor(spec.key, spec.parse, storage) ?? spec.defaults;
}

/**
 * The store of a group of preferences of this browser — the editor's, the terminal's: read once at
 * load, changed one at a time, kept by visitor storage. A storage that throws is a visitor with the
 * defaults, never a broken screen (docs/architecture/web/04-state-and-data.md#estado-de-aba-de-pasta).
 */
export function createPreferencesStore<T extends object>(
  spec: PreferencesSpec<T>,
): UseBoundStore<StoreApi<VisitorPreferencesState<T>>> {
  return create<VisitorPreferencesState<T>>((set, get) => ({
    preferences: readPreferences(spec),
    set: (key, value) => {
      set({
        preferences: withVisitorChange(spec.key, get().preferences, {
          [key]: value,
        } as unknown as Partial<T>),
      });
    },
  }));
}
