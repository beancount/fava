import { createContext } from "svelte";
import type { Readable } from "svelte/store";
import { derived } from "svelte/store";

import type { FiscalYearEnd } from "../lib/interval.ts";
import { fiscal_year_end } from "../stores/fava_options.ts";
import { currencies } from "../stores/index.ts";
import { operating_currency } from "../stores/options.ts";
import type { Tooltip } from "./tooltip.ts";

/** Context data for parsing and rendering of the charts. */
export interface ChartContext {
  /** The list of operating currencies, complemented by the current conversion currency. */
  readonly currencies: readonly string[];
  /** The fiscal year end, to format dates for fiscal intervals. */
  readonly fiscal_year_end: FiscalYearEnd;
}

export const [get_chart_tooltip, set_chart_tooltip] = createContext<Tooltip>();

/**
 * The chart context for a report with the given conversion.
 *
 * The currencies are the operating currencies, adding in the conversion currency.
 */
export const chart_context = (
  conversion: Readable<string>,
): Readable<ChartContext> =>
  derived(
    [operating_currency, currencies, fiscal_year_end, conversion],
    ([$operating_currency, $currencies, $fiscal_year_end, $conversion]) => ({
      currencies:
        $currencies.includes($conversion) &&
        !$operating_currency.includes($conversion)
          ? [...$operating_currency, $conversion]
          : $operating_currency,
      fiscal_year_end: $fiscal_year_end,
    }),
  );
