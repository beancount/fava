import { current_url } from "../reports/report-url.ts";

/** The time filter. */
export const time_filter = current_url.param("time");
/** The account filter. */
export const account_filter = current_url.param("account");
/** The filter with our custom query syntax. */
export const fql_filter = current_url.param("filter");

/** The three entry filters that Fava supports. */
export interface Filters extends Record<string, string> {
  account: string;
  filter: string;
  time: string;
}

/** The three filters as well as conversion and interval. */
export interface FiltersConversionInterval extends Filters {
  conversion: string;
  interval: string;
}

export function get_url_filters(url: URL): FiltersConversionInterval {
  return {
    account: url.searchParams.get("account") ?? "",
    filter: url.searchParams.get("filter") ?? "",
    time: url.searchParams.get("time") ?? "",
    conversion: url.searchParams.get("conversion") ?? "",
    interval: url.searchParams.get("interval") ?? "",
  };
}
