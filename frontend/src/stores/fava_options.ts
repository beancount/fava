import { derived } from "svelte/store";

import { FiscalYearEnd } from "../lib/interval.ts";
import { derived_array, derived_with_equality } from "../lib/store.ts";
import { ledger_data } from "./index.ts";

/** Fava's options */
const fava_options = derived(ledger_data, (v) => v.fava_options);

/** The customized currency conversion select list */
export const conversion_currencies = derived_array(
  fava_options,
  ($fava_options) => $fava_options.conversion_currencies,
);
export const locale = derived(
  fava_options,
  ($fava_options) => $fava_options.locale,
);
export const fiscal_year_end = derived_with_equality(
  fava_options,
  ($fava_options) => $fava_options.fiscal_year_end,
  FiscalYearEnd.default,
  (a, b) => a.equals(b),
);
export const collapse_pattern = derived_array(
  fava_options,
  ($fava_options) => $fava_options.collapse_pattern,
);
export const import_config = derived(
  fava_options,
  ($fava_options) => $fava_options.import_config,
);
export const invert_income_liabilities_equity = derived(
  fava_options,
  ($fava_options) => $fava_options.invert_income_liabilities_equity,
);
export const show_accounts_with_zero_balance = derived(
  fava_options,
  ($fava_options) => $fava_options.show_accounts_with_zero_balance,
);
export const show_accounts_with_zero_transactions = derived(
  fava_options,
  ($fava_options) => $fava_options.show_accounts_with_zero_transactions,
);
export const show_closed_accounts = derived(
  fava_options,
  ($fava_options) => $fava_options.show_closed_accounts,
);
export const show_metadata_indicators = derived(
  fava_options,
  ($fava_options) => $fava_options.show_metadata_indicators,
);
export const sidebar_show_queries = derived(
  fava_options,
  ($fava_options) => $fava_options.sidebar_show_queries,
);
export const uptodate_indicator_grey_lookback_days = derived(
  fava_options,
  ($fava_options) => $fava_options.uptodate_indicator_grey_lookback_days,
);
export const currency_column = derived(
  fava_options,
  ($fava_options) => $fava_options.currency_column,
);
export const indent = derived(
  fava_options,
  ($fava_options) => $fava_options.indent,
);
export const use_external_editor = derived(
  fava_options,
  ($fava_options) => $fava_options.use_external_editor,
);
export const auto_reload = derived(
  fava_options,
  ($fava_options) => $fava_options.auto_reload,
);
export const invert_gains_losses_colors = derived(
  fava_options,
  ($fava_options) => $fava_options.invert_gains_losses_colors,
);
// TODO: equality comparison
export const insert_entry = derived(
  fava_options,
  ($fava_options) => $fava_options.insert_entry,
);
