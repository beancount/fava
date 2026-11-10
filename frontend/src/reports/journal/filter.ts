import { derived } from "svelte/store";

import { escape_for_regex } from "../../lib/regex.ts";
import { fql_filter } from "../../stores/filters.ts";
import { current_url } from "../report-url.ts";

/**
 * The URL prefix for filter links.
 */
const filter_url_prefix = derived(current_url.url, ($url) => {
  const url = new URL($url);
  url.searchParams.delete("filter");
  const search = url.search ? `${url.search.slice(1)}&` : "";
  return `${url.pathname}?${search}filter=`;
});

/**
 * The URL of the current page with a value added to the existing list of
 * filters. Any parts that are interpreted as a regex must be escaped.
 */
export const filter_url = derived(
  [filter_url_prefix, fql_filter],
  ([$prefix, $fql_filter]) => {
    const current = $fql_filter ? `${$fql_filter} ` : "";
    return (value: string): string =>
      $prefix + encodeURIComponent(current + value);
  },
);

/** A quoted regex for filters that matches the string literally. */
export const exact_match = (value: string): string =>
  `"^${escape_for_regex(value)}$"`;
