import type { Readable, Writable } from "svelte/store";
import { derived, writable } from "svelte/store";

/**
 * Track running async operations to show a loading indicator.
 */
export class LoadingState {
  is_loading: Readable<boolean>;
  #current: Writable<Set<symbol>>;

  constructor() {
    this.#current = writable(new Set());
    this.is_loading = derived(this.#current, ($current) => $current.size > 0);
  }

  /**
   * Run the given async function, showing a loading indicator for its duration.
   */
  async run<T>(func: () => T | Promise<T>): Promise<T> {
    const promise = func();
    return this.await(promise);
  }

  /**
   * Await the given promise, showing a loading indicator for its duration.
   */
  async await<T>(promise: T | Promise<T>): Promise<T> {
    const tracker = Symbol();
    try {
      this.#current.update((s) => {
        const new_s = new Set(s);
        new_s.add(tracker);
        return new_s;
      });
      return await promise;
    } finally {
      this.#current.update((s) => {
        const new_s = new Set(s);
        new_s.delete(tracker);
        return new_s;
      });
    }
  }
}
