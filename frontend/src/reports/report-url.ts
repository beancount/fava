/**
 * The URL of a rendered report, which is passed to its components in a context.
 *
 * Unlike the `current_url` store, which changes before the report for a new URL has
 * been loaded, this only changes along with the rendered data. The router updates it
 * for navigations that need no load (view-only parameters and the hash).
 */

import { getContext } from "svelte";
import type { Readable, Writable } from "svelte/store";
import { derived, writable } from "svelte/store";

import type { Interval } from "../lib/interval.ts";
import { get_interval } from "../lib/interval.ts";
import { fiscal_year_end } from "../stores/fava_options.ts";
import type { FavaQueryParameters } from "./query-params.ts";

/** A wrapper around a URL store and some derived stores. */
export class ReportUrl {
  /** The URL of the report - only to be set by the router and routes. */
  readonly url: Writable<URL>;
  /** The key of the chart to show (empty for the default one). */
  readonly chart: Readable<string>;
  /** Whether the charts are shown. */
  readonly show_charts: Readable<boolean>;
  /** The conversion of the report. */
  readonly conversion: Readable<string>;
  /** The interval of the report. */
  readonly interval: Readable<Interval>;

  constructor(url?: URL) {
    this.url = writable(url);
    this.chart = this.param("chart");
    this.show_charts = derived(
      this.param("charts"),
      ($charts) => $charts !== "false",
    );
    this.conversion = derived(
      this.param("conversion"),
      ($conversion) => $conversion || "at_cost",
    );
    this.interval = derived(
      [this.param("interval"), fiscal_year_end],
      ([$interval, $fiscal_year_end]) =>
        get_interval($interval, $fiscal_year_end),
    );
  }

  /** A store of the value of the given search parameter (or the empty string). */
  param(name: FavaQueryParameters): Readable<string> {
    return derived(this.url, ($url) => $url.searchParams.get(name) ?? "");
  }

  /** A store of the given search parameter as an integer (or null if missing or invalid). */
  number_param(name: FavaQueryParameters): Readable<number | null> {
    return derived(this.url, ($url) => {
      const number = Number.parseInt($url.searchParams.get(name) ?? "", 10);
      return Number.isNaN(number) ? null : number;
    });
  }
}

const key = Symbol("report_url");

/**
 * The current URL in the URL bar for use outside of report contexts.
 *
 * This changes before the report for the new URL is loaded, so this is for things
 * like links and filter inputs. Components of a report get the URL of
 * the report with `get_report_url()`.
 */
export const current_url = new ReportUrl();

/** The context to mount the components of a report with. */
export const report_url_context = (
  report_url: ReportUrl,
): Map<symbol, ReportUrl> => new Map([[key, report_url]]);

/**
 * Get the URL of the report that this component is rendered in.
 *
 * Falls back to the current URL outside of a report context, e.g. in modals.
 */
export function get_report_url(): ReportUrl {
  const report_url = getContext<ReportUrl | undefined>(key);
  return report_url ?? current_url;
}
