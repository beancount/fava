import { derived } from "svelte/store";

import { current_url } from "../reports/report-url.ts";

/** The current URL hash. */
export const hash = derived(current_url.url, (u) => u.hash.slice(1));

/** The current URL pathname. */
export const pathname = derived(current_url.url, (u) => u.pathname);

/** The current URL search. */
const search = derived(current_url.url, (u) => u.search);

/** These URL parameters for filters and conversion / interval are synced for most links. */
const synced_search_param_names = [
  "account",
  "charts",
  "conversion",
  "filter",
  "interval",
  "time",
];

/**
 * The search params (as a string) of all values that are synced for links, so this
 * only changes if one of them changes.
 */
export const synced_search_params = derived(search, ($search) => {
  const search_params = new URLSearchParams($search);
  const params = new URLSearchParams();
  for (const name of synced_search_param_names) {
    const value = search_params.get(name);
    if (value != null && value) {
      params.set(name, value);
    }
  }
  return params.toString();
});
