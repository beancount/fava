import { derived, get as store_get } from "svelte/store";

import type { Result } from "./lib/result.ts";
import { err, ok } from "./lib/result.ts";
import { current_url } from "./reports/report-url.ts";
import { use_external_editor } from "./stores/fava_options.ts";
import { base_url } from "./stores/index.ts";
import { pathname, synced_search_params } from "./stores/url.ts";

export class NonRelativeUrlPathError extends Error {
  constructor(pathname: string, $base_url: string) {
    super(`Path '${pathname}' not relative to base url '${$base_url}'.`);
  }
}

/**
 * Get the URL path relative to the base url of the current ledger.
 */
export function get_url_path(
  url: Pick<URL | Location, "pathname">,
): Result<string, NonRelativeUrlPathError> {
  const { pathname } = url;
  const $base_url = store_get(base_url);
  return $base_url && pathname.startsWith($base_url)
    ? ok(decodeURI(pathname.slice($base_url.length)))
    : err(new NonRelativeUrlPathError(pathname, $base_url));
}

/**
 * Get the URL string for one of Fava's reports (pure internal function, just exported for tests).
 * @param $base_url - the current value of base_url
 * @param $synced_search_params - the current value of synced_search_params or the
 *                                empty string if url-synced parameters are not needed.
 * @param report - report name
 * @param params - URL params to set
 * @returns The URL string.
 */
export function url_for_internal(
  $base_url: string,
  $synced_search_params: string,
  report: string,
  params: Record<string, string | number | undefined> | undefined,
): string {
  const url = `${$base_url}${report}`;
  let url_param_string = $synced_search_params;
  if (params) {
    const url_params = new URLSearchParams($synced_search_params);
    Object.entries(params).forEach(([key, value]) => {
      if (value != null) {
        url_params.set(key, value.toString());
      }
    });
    url_param_string = url_params.toString();
  }
  return url_param_string ? `${url}?${url_param_string}` : url;
}

/** The name of the report for a URL path, e.g. `account` for `account/Assets/`. */
const report_name = (path: string) => path.split("/", 1)[0];

/**
 * Get the URL string for one of Fava's reports.
 */
export const url_for = derived(
  [base_url, synced_search_params, pathname, current_url.chart],
  ([$base_url, $synced_search_params, $pathname, $chart]) => {
    const current_report = get_url_path({ pathname: $pathname })
      .map(report_name)
      .unwrap_or(null);
    return (
      report:
        | `${string}/`
        | `download-journal`
        | `download-query/query_result.${string}`
        | `help/${string}`,
      params?: Record<string, string | number | undefined>,
    ): string => {
      if (current_report === report_name(report) && $chart !== "") {
        return url_for_internal($base_url, $synced_search_params, report, {
          chart: $chart,
          ...params,
        });
      }
      return url_for_internal($base_url, $synced_search_params, report, params);
    };
  },
);

/**
 * Get the URL string for one of Fava's reports - without synced params.
 */
export const url_for_raw = derived(
  [base_url],
  ([$base_url]) =>
    (
      report: string,
      params?: Record<string, string | number | undefined>,
    ): string =>
      url_for_internal($base_url, "", report, params),
);

export interface SourceLink {
  href: string;
  mode: "command" | "internal";
}

/** Link target for the source location of an entry. */
export const sourceLink = derived<
  [typeof url_for, typeof use_external_editor],
  (file_path: string, line: string) => SourceLink
>(
  [url_for, use_external_editor],
  ([$url_for, $use_external_editor]) =>
    (file_path: string, line: string): SourceLink => {
      if ($use_external_editor) {
        return { href: "#", mode: "command" };
      }
      return {
        href: $url_for("editor/", { file_path, line }),
        mode: "internal",
      };
    },
);

/** URL for the account report (derived store to keep track of filter changes.). */
export const url_for_account = derived(
  url_for,
  ($url_for) =>
    (account: string, params?: { r?: string; time?: string }): string =>
      $url_for(`account/${account}/`, params),
);
