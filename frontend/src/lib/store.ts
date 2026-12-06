import type { Readable, Writable } from "svelte/store";
import { derived, writable } from "svelte/store";

import type { StrictEquality } from "./equals.ts";
import { shallow_equal } from "./equals.ts";
import { parse_json } from "./json.ts";
import type { Validator } from "./validation.ts";

/**
 * Create a derived store that only updates if the value changed according to the given equality check.
 * @param store - The store to derive the value from.
 * @param getter - A getter that obtains the value that should be contained in the store.
 * @param initial - The initial value of the store.
 * @param equals - The equality check to compare the old and new values with.
 */
export function derived_with_equality<S, T>(
  store: Readable<S>,
  getter: (values: S) => T,
  initial: T,
  equals: (a: T, b: T) => boolean,
): Readable<T> {
  let value = initial;
  return derived(
    store,
    (store_val, set) => {
      const new_value = getter(store_val);
      if (!equals(value, new_value)) {
        set(new_value);
        value = new_value;
      }
    },
    value,
  );
}

/**
 * Create a derived store that does a shallow array equality check.
 * @param store - The store to derive the value from.
 * @param getter - A getter that obtains the array that should be contained in the store.
 */
export function derived_array<S, T extends StrictEquality>(
  store: Readable<S>,
  getter: (values: S) => readonly T[],
): Readable<readonly T[]> {
  return derived_with_equality(store, getter, [], shallow_equal);
}

/** A store that has its value synced to localStorage. */
export type LocalStoreSyncedStore<T> = Writable<T> & {
  /** The key that this is stored under in localStorage. */
  key: string;
  /** List all the values that this store can take. */
  values: () => [T, string][];
};

/** Keep track of all created stores, with a function to set their value from JSON. */
const local_storage_synced_stores = new Map<
  string,
  (json: string) => boolean
>();

/**
 * Set the value of a localStorage-synced store from a JSON string.
 *
 * The value is only set if a store with the given key exists and the value
 * passes the validator of the store.
 * @param key - The key of the store (without the `fava-` prefix).
 * @param json - The JSON-encoded value to set.
 * @returns Whether the value was set.
 */
export function set_local_storage_synced_store_from_json(
  key: string,
  json: string,
): boolean {
  const set_from_json = local_storage_synced_stores.get(`fava-${key}`);
  return set_from_json ? set_from_json(json) : false;
}

/**
 * Create a store that syncs its value to localStorage.
 * @param key - The key to save this with in localStorage (will be prefixed with `fava-`).
 * @param validator - A Validator to check the loaded value.
 * @param init - A default to initialise the store with if localStorage is empty.
 * @param values - An optional enumerator of all possible values and descriptions.
 */
export function local_storage_synced_store<T>(
  key: string,
  validator: Validator<T>,
  init: () => T,
  values: () => [T, string][] = () => [],
): LocalStoreSyncedStore<T> {
  if (key.startsWith("fava")) {
    throw new Error("INTERNAL: should be called without 'fava-' prefix.");
  }
  const full_key = `fava-${key}`;
  if (local_storage_synced_stores.has(full_key)) {
    throw new Error(`INTERNAL: duplicate store with key '${key}'.`);
  }

  // Create a store which is empty first but reads the value from
  // localStorage on the first subscription.
  const {
    set: store_set,
    update: store_update,
    subscribe,
  } = writable<T>(undefined, (set) => {
    const set_from_stored_value = (stored: string | null) => {
      let initial: T | null = null;
      if (stored != null) {
        const res = parse_json(stored).and_then(validator);
        if (res.is_ok) {
          initial = res.value;
        }
      }
      set(initial ?? init());
    };
    set_from_stored_value(localStorage.getItem(full_key));

    const listener = (event: StorageEvent) => {
      if (event.storageArea === localStorage && event.key === full_key) {
        set_from_stored_value(event.newValue);
      }
    };

    window.addEventListener("storage", listener);
    return () => {
      window.removeEventListener("storage", listener);
    };
  });

  const set = (val: T) => {
    localStorage.setItem(full_key, JSON.stringify(val));
    store_set(val);
  };

  local_storage_synced_stores.set(full_key, (json) => {
    const res = parse_json(json).and_then(validator);
    if (res.is_ok) {
      set(res.value);
    }
    return res.is_ok;
  });

  return {
    set,
    update: (updater) => {
      store_update((old_val) => {
        const val = updater(old_val);
        localStorage.setItem(full_key, JSON.stringify(val));
        return val;
      });
    },
    subscribe,
    key: full_key,
    values,
  };
}
