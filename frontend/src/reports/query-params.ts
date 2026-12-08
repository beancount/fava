/**
 * The various query parameters used in Fava.
 */
export type FavaQueryParameters =
  | "account"
  | "chart"
  | "charts"
  | "conversion"
  | "extract_filename"
  | "extract_importer"
  | "filter"
  | "interval"
  | "line"
  | "query_string"
  | "time";

/** These URL parameters only change the view of the current page. */
const view_only_search_param_names: FavaQueryParameters[] = [
  "chart",
  "charts",
  "extract_filename",
  "extract_importer",
  "line",
  "query_string",
];

/** Strip all view only search params. */
export function without_view_only_params(url: URL): URLSearchParams {
  const params = new URLSearchParams(url.searchParams);
  for (const name of view_only_search_param_names) {
    params.delete(name);
  }
  return params;
}

/** Set a query parameter, mutating the URL in place. */
export function set_query_param(
  url: URL,
  key: FavaQueryParameters,
  value: string,
): void {
  if (value) {
    url.searchParams.set(key, value);
  } else {
    url.searchParams.delete(key);
  }
}
